import crypto from 'crypto';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { ALLOWED_IMAGE_MIME_TYPES, MAX_IMAGE_SIZE_BYTES } from '@shopsphere/shared';
import { env } from '../config/env';
import { getS3Client } from '../config/s3';
import { AppError } from '../utils/AppError';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};

const ALLOWED_FOLDERS = new Set(['products', 'avatars', 'stores', 'banners', 'reviews']);

export async function createPresignedUploadUrl(params: {
  folder: string;
  contentType: string;
  fileSize: number;
  userId: string;
}) {
  if (!ALLOWED_FOLDERS.has(params.folder)) {
    throw AppError.badRequest('Invalid upload folder.');
  }
  if (!ALLOWED_IMAGE_MIME_TYPES.includes(params.contentType as (typeof ALLOWED_IMAGE_MIME_TYPES)[number])) {
    throw AppError.badRequest('Unsupported image type. Allowed: JPEG, PNG, WebP, AVIF.');
  }
  if (params.fileSize <= 0 || params.fileSize > MAX_IMAGE_SIZE_BYTES) {
    throw AppError.badRequest('File size must be between 1 byte and 5 MB.');
  }

  const client = getS3Client();
  if (!client) {
    throw AppError.serviceUnavailable(
      'AWS S3 is not configured. Please set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, and AWS_S3_BUCKET in the backend environment.'
    );
  }

  const ext = MIME_TO_EXT[params.contentType] || 'jpg';
  const uniqueName = `${crypto.randomUUID()}.${ext}`;
  const key = `${params.folder}/${params.userId}/${uniqueName}`;

  const command = new PutObjectCommand({
    Bucket: env.AWS_S3_BUCKET,
    Key: key,
    ContentType: params.contentType,
    ContentLength: params.fileSize,
    CacheControl: 'public, max-age=31536000, immutable',
  });

  const uploadUrl = await getSignedUrl(client, command, { expiresIn: 300 });
  const publicUrl = env.AWS_CDN_URL
    ? `${env.AWS_CDN_URL.replace(/\/$/, '')}/${key}`
    : await getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }),
        { expiresIn: 3600 }
      );

  return { uploadUrl, key, publicUrl, expiresIn: 300 };
}

export async function getSignedDownloadUrl(key: string): Promise<string> {
  if (env.AWS_CDN_URL) {
    return `${env.AWS_CDN_URL.replace(/\/$/, '')}/${key}`;
  }
  const client = getS3Client();
  if (!client) {
    throw AppError.serviceUnavailable('AWS S3 is not configured.');
  }
  return getSignedUrl(
    client,
    new GetObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }),
    { expiresIn: 3600 }
  );
}

export async function deleteS3Object(key: string): Promise<void> {
  const client = getS3Client();
  if (!client) return;
  await client.send(new DeleteObjectCommand({ Bucket: env.AWS_S3_BUCKET, Key: key }));
}
