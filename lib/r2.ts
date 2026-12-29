/**
 * Stockage des photos sur Cloudflare R2 (API compatible S3). Serveur uniquement.
 * Actif dès que les variables R2_* sont définies ; sinon lib/storage.ts reste
 * sur Supabase Storage. Les variables sont lues à l'appel, pas à l'import
 * (les scripts chargent .env.local après les imports).
 */
import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const REQUIRED = ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET"] as const;

export function isR2Enabled(): boolean {
  const missing = REQUIRED.filter((name) => !process.env[name]);
  if (missing.length === REQUIRED.length) return false;
  // Une configuration à moitié remplie ne doit pas retomber en silence sur Supabase.
  if (missing.length > 0) {
    throw new Error(`Configuration R2 incomplète : ${missing.join(", ")}.`);
  }
  return true;
}

let cachedClient: S3Client | null = null;

function client(): S3Client {
  return (cachedClient ??= new S3Client({
    region: "auto",
    // R2_ENDPOINT : seulement pour un bucket avec juridiction (ex. Union européenne).
    endpoint:
      process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    forcePathStyle: true,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  }));
}

const bucket = () => process.env.R2_BUCKET!;

export async function r2Upload(path: string, buffer: Buffer, contentType: string) {
  await client().send(
    new PutObjectCommand({ Bucket: bucket(), Key: path, Body: buffer, ContentType: contentType })
  );
}

export async function r2Download(path: string): Promise<Buffer> {
  const { Body } = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: path }));
  if (!Body) throw new Error(`Fichier R2 vide (${path}).`);
  return Buffer.from(await Body.transformToByteArray());
}

export async function r2Exists(path: string): Promise<boolean> {
  try {
    await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: path }));
    return true;
  } catch (error) {
    if (error instanceof Error && error.name === "NotFound") return false;
    throw error;
  }
}

/** Comme Supabase, échoue si le fichier n'existe pas (la route de téléchargement s'en sert). */
export async function r2SignedUrl(path: string, expiresInSeconds: number): Promise<string> {
  if (!(await r2Exists(path))) {
    throw new Error(`Échec de la signature d'URL (${path}) : fichier introuvable.`);
  }
  return getSignedUrl(client(), new GetObjectCommand({ Bucket: bucket(), Key: path }), {
    expiresIn: expiresInSeconds,
  });
}

export async function r2Remove(paths: string[]) {
  // 1 000 clés maximum par requête.
  for (let i = 0; i < paths.length; i += 1000) {
    const { Errors } = await client().send(
      new DeleteObjectsCommand({
        Bucket: bucket(),
        Delete: { Objects: paths.slice(i, i + 1000).map((Key) => ({ Key })), Quiet: true },
      })
    );
    if (Errors?.length) throw new Error(`Échec de suppression R2 : ${Errors[0].Message}`);
  }
}

export async function r2List(prefix: string): Promise<string[]> {
  const keys: string[] = [];
  let token: string | undefined;
  do {
    const page = await client().send(
      new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token })
    );
    keys.push(...(page.Contents ?? []).flatMap((item) => (item.Key ? [item.Key] : [])));
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}
