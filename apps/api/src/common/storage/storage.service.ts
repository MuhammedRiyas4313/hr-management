import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface StoredFileResult {
  storageKey: string;
  size: number;
}

@Injectable()
export class StorageService {
  private readonly rootDir = path.resolve(process.cwd(), 'storage', 'employee-documents');

  constructor() {
    fs.mkdirSync(this.rootDir, { recursive: true });
  }

  private resolveSafePath(storageKey: string): string {
    if (!/^[a-zA-Z0-9_-]+(\.[a-zA-Z0-9]+)?$/.test(storageKey)) {
      throw new BadRequestException('Invalid storage key');
    }
    const target = path.resolve(this.rootDir, storageKey);
    if (!target.startsWith(this.rootDir + path.sep)) {
      throw new BadRequestException('Invalid storage path');
    }
    return target;
  }

  async saveFile(buffer: Buffer, extension: string): Promise<StoredFileResult> {
    const safeExt = extension.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
    const storageKey = safeExt ? `${randomUUID()}.${safeExt}` : randomUUID();
    const fullPath = this.resolveSafePath(storageKey);
    await fs.promises.writeFile(fullPath, buffer);
    return { storageKey, size: buffer.length };
  }

  getReadStream(storageKey: string): fs.ReadStream {
    const fullPath = this.resolveSafePath(storageKey);
    if (!fs.existsSync(fullPath)) {
      throw new NotFoundException('Document file not found in storage');
    }
    return fs.createReadStream(fullPath);
  }

  async deleteFile(storageKey: string): Promise<void> {
    const fullPath = this.resolveSafePath(storageKey);
    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
  }
}
