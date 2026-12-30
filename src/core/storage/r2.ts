import { createHmac, timingSafeEqual } from 'node:crypto';

import { envConfigs } from '@/config';

import type {
  StorageConfigs,
  StorageDownloadUploadOptions,
  StorageProvider,
  StorageUploadOptions,
  StorageUploadResult,
} from '.';

interface R2Binding {
  head(key: string): Promise<unknown | null>;
  get(key: string): Promise<{ body: ReadableStream } | null>;
  put(
    key: string,
    value: Uint8Array,
    options: {
      httpMetadata: { contentType: string; contentDisposition: string };
    }
  ): Promise<unknown>;
}

/**
 * R2 storage provider configs
 * @docs https://developers.cloudflare.com/r2/
 */
export interface R2Configs extends StorageConfigs {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  uploadPath?: string;
  region?: string;
  endpoint?: string;
  publicDomain?: string;
}

/**
 * R2 storage provider implementation
 * @website https://www.cloudflare.com/products/r2/
 */
export class R2Provider implements StorageProvider {
  readonly name = 'r2';
  configs: R2Configs;

  constructor(
    configs: R2Configs,
    private readonly binding?: R2Binding
  ) {
    this.configs = configs;
  }

  private getUploadPath() {
    let uploadPath = this.configs.uploadPath || 'uploads';
    if (uploadPath.startsWith('/')) {
      uploadPath = uploadPath.slice(1);
    }
    if (uploadPath.endsWith('/')) {
      uploadPath = uploadPath.slice(0, -1);
    }
    return uploadPath;
  }

  private getEndpoint() {
    return (
      this.configs.endpoint ||
      `https://${this.configs.accountId}.r2.cloudflarestorage.com`
    );
  }

  // Bind each link to one object. The filename stays last for the
  // image-to-video provider's own-upload check.
  private imageSignature(key: string) {
    if (!envConfigs.auth_secret) throw new Error('AUTH_SECRET is required.');
    return createHmac('sha256', envConfigs.auth_secret)
      .update(`r2-image:${this.configs.bucket}/${this.getUploadPath()}/${key}`)
      .digest('hex');
  }

  async readSignedImage(key: string, signature: string) {
    if (!this.binding || !/^[a-f0-9]{64}$/.test(signature)) return null;
    const match = /^([a-f0-9]{32})\.(jpg|png|webp|gif|avif|heic|heif)$/.exec(
      key
    );
    if (
      !match ||
      !timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(this.imageSignature(key))
      )
    ) {
      return null;
    }
    const object = await this.binding.get(`${this.getUploadPath()}/${key}`);
    if (!object) return null;
    const type = match[2] === 'jpg' ? 'jpeg' : match[2];
    return { body: object.body, contentType: `image/${type}` };
  }

  getPublicUrl = (options: { key: string; bucket?: string }) => {
    const uploadBucket = options.bucket || this.configs.bucket;
    const uploadPath = this.getUploadPath();
    if (this.binding && !this.configs.publicDomain) {
      const base = envConfigs.app_url.replace(/\/+$/, '');
      return `${base}/api/storage/image/${this.imageSignature(options.key)}/${options.key}`;
    }
    const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;
    return this.configs.publicDomain
      ? `${this.configs.publicDomain}/${uploadPath}/${options.key}`
      : url;
  };

  exists = async (options: { key: string; bucket?: string }) => {
    try {
      const uploadBucket = options.bucket || this.configs.bucket;
      if (!uploadBucket) return false;
      const uploadPath = this.getUploadPath();
      if (this.binding) {
        if (uploadBucket !== this.configs.bucket) return false;
        return Boolean(await this.binding.head(`${uploadPath}/${options.key}`));
      }
      const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;

      const { AwsClient } = await import('aws4fetch');
      const client = new AwsClient({
        accessKeyId: this.configs.accessKeyId,
        secretAccessKey: this.configs.secretAccessKey,
        region: this.configs.region || 'auto',
      });

      const response = await client.fetch(
        new Request(url, {
          method: 'HEAD',
        })
      );

      return response.ok;
    } catch {
      return false;
    }
  };

  async uploadFile(
    options: StorageUploadOptions
  ): Promise<StorageUploadResult> {
    try {
      const uploadBucket = options.bucket || this.configs.bucket;
      if (!uploadBucket) {
        return {
          success: false,
          error: 'Bucket is required',
          provider: this.name,
        };
      }

      const bodyArray =
        options.body instanceof Buffer
          ? new Uint8Array(options.body)
          : options.body;

      const uploadPath = this.getUploadPath();
      if (this.binding) {
        if (uploadBucket !== this.configs.bucket) {
          throw new Error(
            'The requested bucket does not match the R2 binding.'
          );
        }
        const key = `${uploadPath}/${options.key}`;
        await this.binding.put(key, bodyArray, {
          httpMetadata: {
            contentType: options.contentType || 'application/octet-stream',
            contentDisposition: options.disposition || 'inline',
          },
        });
        return {
          success: true,
          location: `r2://${uploadBucket}/${key}`,
          bucket: uploadBucket,
          uploadPath,
          key: options.key,
          filename: options.key.split('/').pop(),
          url:
            this.configs.publicDomain ||
            options.contentType?.startsWith('image/')
              ? this.getPublicUrl(options)
              : undefined,
          provider: this.name,
        };
      }

      // R2 endpoint format: https://<accountId>.r2.cloudflarestorage.com
      // Use custom endpoint if provided, otherwise use default
      const url = `${this.getEndpoint()}/${uploadBucket}/${uploadPath}/${options.key}`;

      const { AwsClient } = await import('aws4fetch');

      // R2 uses "auto" as region for S3 API compatibility
      const client = new AwsClient({
        accessKeyId: this.configs.accessKeyId,
        secretAccessKey: this.configs.secretAccessKey,
        region: this.configs.region || 'auto',
      });

      const headers: Record<string, string> = {
        'Content-Type': options.contentType || 'application/octet-stream',
        'Content-Disposition': options.disposition || 'inline',
        'Content-Length': bodyArray.length.toString(),
      };

      const request = new Request(url, {
        method: 'PUT',
        headers,
        body: bodyArray as any,
      });

      const response = await client.fetch(request);

      if (!response.ok) {
        return {
          success: false,
          error: `Upload failed: ${response.statusText}`,
          provider: this.name,
        };
      }

      const publicUrl =
        this.getPublicUrl({ key: options.key, bucket: uploadBucket }) || url;

      return {
        success: true,
        location: url,
        bucket: uploadBucket,
        uploadPath: uploadPath,
        key: options.key,
        filename: options.key.split('/').pop(),
        url: publicUrl,
        provider: this.name,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        provider: this.name,
      };
    }
  }

  async downloadAndUpload(
    options: StorageDownloadUploadOptions
  ): Promise<StorageUploadResult> {
    try {
      const response = await fetch(options.url);
      if (!response.ok) {
        return {
          success: false,
          error: `HTTP error! status: ${response.status}`,
          provider: this.name,
        };
      }

      if (!response.body) {
        return {
          success: false,
          error: 'No body in response',
          provider: this.name,
        };
      }

      const arrayBuffer = await response.arrayBuffer();
      const body = new Uint8Array(arrayBuffer);

      return this.uploadFile({
        body,
        key: options.key,
        bucket: options.bucket,
        contentType: options.contentType,
        disposition: options.disposition,
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        provider: this.name,
      };
    }
  }
}

/**
 * Create R2 provider with configs
 */
export function createR2Provider(configs: R2Configs): R2Provider {
  return new R2Provider(configs);
}

/** Both the admin connection test and application uploads use this provider. */
export function r2FromSettings(settings: Record<string, string>) {
  const bucket = settings.r2_bucket_name;
  const useBinding = settings.r2_use_binding === 'true';
  let binding: R2Binding | undefined;
  if (useBinding) {
    const env = (
      globalThis as typeof globalThis & {
        __CF_ENV__?: { BUCKET?: R2Binding; R2_BUCKET_NAME?: string };
      }
    ).__CF_ENV__;
    if (!env?.BUCKET || !bucket || bucket !== env.R2_BUCKET_NAME) {
      throw new Error(
        'Check the BUCKET binding and R2_BUCKET_NAME in wrangler.jsonc.'
      );
    }
    binding = env.BUCKET;
  } else if (!bucket || !settings.r2_access_key || !settings.r2_secret_key) {
    return null;
  }

  return new R2Provider(
    {
      accountId: settings.r2_account_id || '',
      accessKeyId: useBinding ? '' : settings.r2_access_key,
      secretAccessKey: useBinding ? '' : settings.r2_secret_key,
      bucket,
      uploadPath: settings.r2_upload_path,
      region: 'auto',
      endpoint: settings.r2_endpoint || undefined,
      publicDomain: settings.r2_domain?.replace(/\/+$/, '') || undefined,
    },
    binding
  );
}
