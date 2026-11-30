import { mkdir, readdir, readFile, writeFile, link, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const validId = /^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/;
/** One atomically replaced JSON file per record. */
export class JsonDirectoryStore<T extends { id: string }> {
  private directory: string;
  constructor(root: string, name: string) { this.directory = path.join(root, name); }
  protected file(id: string) {
    if (!validId.test(id)) throw Error('Invalid record ID');
    return path.join(this.directory, `${id}.json`);
  }
  async read(id: string): Promise<T | null> {
    try { return JSON.parse(await readFile(this.file(id), 'utf8')); }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
  }
  protected async ids() {
    await mkdir(this.directory, { recursive: true });
    return (await readdir(this.directory)).filter(file => file.endsWith('.json') && validId.test(file.slice(0, -5))).map(file => file.slice(0, -5));
  }
  async list(): Promise<T[]> {
    const ids = await this.ids();
    const records: T[] = [];
    for (let i = 0; i < ids.length; i += 32) {
      const batch = await Promise.all(ids.slice(i, i + 32).map(id => this.read(id)));
      for (const item of batch) if (item) records.push(item);
    }
    return records;
  }
  async delete(id: string) { await rm(this.file(id), { force: true }); }
  /** Publish a complete new record only if its ID is still available. */
  async create(item: T): Promise<boolean> {
    try { await this.write(item, link); return true; }
    catch (error) { if ((error as NodeJS.ErrnoException).code === 'EEXIST') return false; throw error; }
  }
  async save(item: T) { await this.write(item, rename); }
  private async write(item: T, publish: (from: string, to: string) => Promise<void>) {
    await mkdir(this.directory, { recursive: true });
    const temporary = path.join(this.directory, `.${randomUUID()}.tmp`);
    try { await writeFile(temporary, JSON.stringify(item), { mode: 0o600 }); await publish(temporary, this.file(item.id)); }
    finally { await rm(temporary, { force: true }); }
  }
}
