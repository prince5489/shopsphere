import { S3Client } from '@aws-sdk/client-s3';
import { env } from './env';

let s3ClientInstance: S3Client | null = null;

export function getS3Client(): S3Client | null {
  if (!env.hasS3) return null;
  if (!s3ClientInstance) {
    s3ClientInstance = new S3Client({
      region: env.AWS_REGION,
      credentials: {
        accessKeyId: env.AWS_ACCESS_KEY_ID,
        secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3ClientInstance;
}
