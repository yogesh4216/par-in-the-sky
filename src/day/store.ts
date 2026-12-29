import { readDay, writeDay, type Day, type SavedRace } from './day.ts';

/** Where the day is kept. Every call returns when the browser says the data is on the disk. */
export interface DayStore {
  /** 'database' survives a power cut, 'simple' nearly always, 'memory' does not survive a reload. */
  readonly kind: 'database' | 'simple' | 'memory';
  load(): Promise<Day | null>;
  /** Writes one race. Cheap, whatever the size of the day. */
  add(race: SavedRace, day: Day): Promise<void>;
  /** Writes everything but the races. */
  update(day: Day): Promise<void>;
  /** Starts another day. The day before is kept as a spare. */
  begin(day: Day): Promise<void>;
  /** The day that the last `begin` replaced. */
  spare(): Promise<Day | null>;
}

const about = ({ races: _, ...rest }: Day) => rest;

const done = (change: IDBTransaction) => new Promise<void>((resolve, reject) => {
  change.oncomplete = () => resolve();
  change.onabort = change.onerror = () => reject(change.error);
});
const result = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

class DatabaseStore implements DayStore {
  readonly kind = 'database';
  readonly #database: IDBDatabase;

  constructor(database: IDBDatabase) {
    this.#database = database;
  }

  static open(name: string): Promise<DatabaseStore> {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('about');
        request.result.createObjectStore('races', { autoIncrement: true });
      };
      request.onsuccess = () => resolve(new DatabaseStore(request.result));
      request.onerror = () => reject(request.error);
      request.onblocked = () => reject(new Error('The database is blocked.'));
    });
  }

  /** "Strict" makes the browser wait for the disk, so a power cut cannot take a finished race. */
  #change(): IDBTransaction {
    return this.#database.transaction(['about', 'races'], 'readwrite', { durability: 'strict' });
  }

  async load(): Promise<Day | null> {
    const read = this.#database.transaction(['about', 'races']);
    const [day, races] = await Promise.all([
      result<Omit<Day, 'races'> | undefined>(read.objectStore('about').get('today')), result<SavedRace[]>(read.objectStore('races').getAll()),
    ]);
    return day ? { ...day, races } : null;
  }

  async add(race: SavedRace, day: Day): Promise<void> {
    const change = this.#change();
    change.objectStore('races').add(race);
    change.objectStore('about').put(about(day), 'today');
    await done(change);
  }

  async update(day: Day): Promise<void> {
    const change = this.#change();
    change.objectStore('about').put(about(day), 'today');
    await done(change);
  }

  async begin(day: Day): Promise<void> {
    const before = await this.load();
    const change = this.#change();
    const races = change.objectStore('races');
    if (before && before.races.length > 0) change.objectStore('about').put(before, 'spare');
    races.clear();
    for (const race of day.races) races.add(race);
    change.objectStore('about').put(about(day), 'today');
    await done(change);
  }

  async spare(): Promise<Day | null> {
    return (await result<Day | undefined>(this.#database.transaction('about').objectStore('about').get('spare'))) ?? null;
  }
}

class SimpleStore implements DayStore {
  readonly kind: 'simple' | 'memory';
  readonly #name: string;
  readonly #keep: Pick<Storage, 'getItem' | 'setItem'>;

  constructor(kind: 'simple' | 'memory', name: string, keep: Pick<Storage, 'getItem' | 'setItem'>) {
    this.kind = kind;
    this.#name = name;
    this.#keep = keep;
  }

  #read(key: string): Day | null {
    const text = this.#keep.getItem(`${this.#name}-${key}`);
    try {
      return text ? readDay(text) : null;
    } catch {
      return null;
    }
  }

  async load(): Promise<Day | null> {
    return this.#read('today');
  }

  async add(_: SavedRace, day: Day): Promise<void> {
    await this.update(day);
  }

  async update(day: Day): Promise<void> {
    this.#keep.setItem(`${this.#name}-today`, writeDay(day));
  }

  async begin(day: Day): Promise<void> {
    const before = this.#read('today');
    if (before && before.races.length > 0) this.#keep.setItem(`${this.#name}-spare`, writeDay(before));
    await this.update(day);
  }

  async spare(): Promise<Day | null> {
    return this.#read('spare');
  }
}

/** The best store this browser offers. Days with different names stay apart. */
export async function openStore(name: string): Promise<DayStore> {
  try {
    const store = await DatabaseStore.open(name);
    await store.load();
    return store;
  } catch {
    // Some private windows have no database.
  }
  try {
    localStorage.setItem(`${name}-test`, '1');
    localStorage.removeItem(`${name}-test`);
    return new SimpleStore('simple', name, localStorage);
  } catch {
    const memory = new Map<string, string>();
    return new SimpleStore('memory', name, { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => void memory.set(key, value) });
  }
}

