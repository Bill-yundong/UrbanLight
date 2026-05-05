import { openDB, type IDBPDatabase } from 'idb';

const DB_NAME = 'UrbanLight_LogHub';
const DB_VERSION = 1;

export type LogType = 'phase_change' | 'flow_update' | 'adaptive_decision' | 'error' | 'system';
export type SyncStatus = 'pending' | 'synced' | 'failed';

export interface TimingLogEntry {
	id?: number;
	intersectionId: string;
	phaseId: string;
	phaseName: string;
	timestamp: number;
	duration: number;
	type: LogType;
	syncStatus?: SyncStatus;
	syncedAt?: number;
	metadata?: {
		flowData?: {
			north?: number;
			south?: number;
			east?: number;
			west?: number;
		};
		adaptiveDecision?: {
			reason: string;
			confidence: number;
			isAdaptive: boolean;
		};
		custom?: Record<string, unknown>;
	};
}

export interface LogQueryOptions {
	intersectionId?: string;
	startTime?: number;
	endTime?: number;
	type?: LogType;
	syncStatus?: SyncStatus;
	limit?: number;
	offset?: number;
}

export interface SyncStatistics {
	total: number;
	pending: number;
	synced: number;
	failed: number;
}

class IndexedDBLogHub {
	private db: IDBPDatabase<typeof DB_NAME> | null = null;
	private isInitialized: boolean = false;

	async initialize(): Promise<boolean> {
		if (this.isInitialized && this.db) {
			return true;
		}

		try {
			this.db = await openDB(DB_NAME, DB_VERSION, {
				upgrade(db: IDBPDatabase<typeof DB_NAME>) {
					if (!db.objectStoreNames.contains('timing_logs')) {
						const logStore = db.createObjectStore('timing_logs', {
							keyPath: 'id',
							autoIncrement: true
						});

						logStore.createIndex('intersectionId', 'intersectionId', { unique: false });
						logStore.createIndex('timestamp', 'timestamp', { unique: false });
						logStore.createIndex('type', 'type', { unique: false });
						logStore.createIndex('syncStatus', 'syncStatus', { unique: false });
						logStore.createIndex('intersection_timestamp', ['intersectionId', 'timestamp'], {
							unique: false
						});
					}

					if (!db.objectStoreNames.contains('sync_metadata')) {
						db.createObjectStore('sync_metadata', { keyPath: 'id' });
					}
				}
			});

			this.isInitialized = true;
			console.log(`IndexedDB initialized: ${DB_NAME} v${DB_VERSION}`);
			return true;
		} catch (error) {
			console.error('Failed to initialize IndexedDB:', error);
			return false;
		}
	}

	async recordLog(entry: Omit<TimingLogEntry, 'id'>): Promise<number | null> {
		if (!this.isInitialized || !this.db) {
			console.warn('IndexedDB not initialized');
			return null;
		}

		try {
			const completeEntry: TimingLogEntry = {
				...entry,
				syncStatus: entry.syncStatus || 'pending'
			};

			const id = await this.db.add('timing_logs', completeEntry);
			return id as number;
		} catch (error) {
			console.error('Failed to record log:', error);
			return null;
		}
	}

	async recordLogs(entries: Omit<TimingLogEntry, 'id'>[]): Promise<number[]> {
		if (!this.isInitialized || !this.db) {
			console.warn('IndexedDB not initialized');
			return [];
		}

		const ids: number[] = [];
		const tx = this.db.transaction('timing_logs', 'readwrite');
		const store = tx.store;

		try {
			for (const entry of entries) {
				const completeEntry: TimingLogEntry = {
					...entry,
					syncStatus: entry.syncStatus || 'pending'
				};
				const id = await store.add(completeEntry);
				ids.push(id as number);
			}
			await tx.done;
			return ids;
		} catch (error) {
			console.error('Failed to record logs:', error);
			return ids;
		}
	}

	async getLog(id: number): Promise<TimingLogEntry | null> {
		if (!this.isInitialized || !this.db) {
			return null;
		}

		try {
			const entry = await this.db.get('timing_logs', id);
			return entry || null;
		} catch (error) {
			console.error('Failed to get log:', error);
			return null;
		}
	}

	async queryLogs(options: LogQueryOptions = {}): Promise<TimingLogEntry[]> {
		if (!this.isInitialized || !this.db) {
			return [];
		}

		try {
			let results: TimingLogEntry[] = [];

			let indexName: string | null = null;
			let range: IDBKeyRange | null = null;

			if (options.intersectionId && options.startTime) {
				indexName = 'intersection_timestamp';
				range = IDBKeyRange.bound(
					[options.intersectionId, options.startTime],
					[options.intersectionId, options.endTime || Date.now()]
				);
			} else if (options.intersectionId) {
				indexName = 'intersectionId';
				range = IDBKeyRange.only(options.intersectionId);
			} else if (options.startTime) {
				indexName = 'timestamp';
				range = IDBKeyRange.bound(options.startTime, options.endTime || Date.now());
			} else if (options.type) {
				indexName = 'type';
				range = IDBKeyRange.only(options.type);
			} else if (options.syncStatus) {
				indexName = 'syncStatus';
				range = IDBKeyRange.only(options.syncStatus);
			}

			if (indexName && range) {
				results = await this.db.getAllFromIndex('timing_logs', indexName, range);
			} else {
				results = await this.db.getAll('timing_logs');
			}

			results = results.sort((a, b) => b.timestamp - a.timestamp);

			if (options.offset !== undefined && options.limit !== undefined) {
				results = results.slice(options.offset, options.offset + options.limit);
			} else if (options.limit !== undefined) {
				results = results.slice(0, options.limit);
			}

			return results;
		} catch (error) {
			console.error('Failed to query logs:', error);
			return [];
		}
	}

	async updateLog(id: number, updates: Partial<TimingLogEntry>): Promise<boolean> {
		if (!this.isInitialized || !this.db) {
			return false;
		}

		try {
			const entry = await this.db.get('timing_logs', id);
			if (!entry) {
				return false;
			}

			const updatedEntry = { ...entry, ...updates };
			await this.db.put('timing_logs', updatedEntry);
			return true;
		} catch (error) {
			console.error('Failed to update log:', error);
			return false;
		}
	}

	async deleteLog(id: number): Promise<boolean> {
		if (!this.isInitialized || !this.db) {
			return false;
		}

		try {
			await this.db.delete('timing_logs', id);
			return true;
		} catch (error) {
			console.error('Failed to delete log:', error);
			return false;
		}
	}

	async deleteLogsOlderThan(timestamp: number): Promise<number> {
		if (!this.isInitialized || !this.db) {
			return 0;
		}

		try {
			const tx = this.db.transaction('timing_logs', 'readwrite');
			const store = tx.store;
			const index = store.index('timestamp');

			let count = 0;
			const range = IDBKeyRange.upperBound(timestamp);

			let cursor = await index.openCursor(range);
			while (cursor) {
				await cursor.delete();
				count++;
				cursor = await cursor.continue();
			}

			await tx.done;
			return count;
		} catch (error) {
			console.error('Failed to delete old logs:', error);
			return 0;
		}
	}

	async getLogCount(options?: LogQueryOptions): Promise<number> {
		if (!this.isInitialized || !this.db) {
			return 0;
		}

		try {
			if (!options) {
				return await this.db.count('timing_logs');
			}

			const logs = await this.queryLogs(options);
			return logs.length;
		} catch (error) {
			console.error('Failed to get log count:', error);
			return 0;
		}
	}

	async markAsSynced(ids: number[]): Promise<boolean> {
		if (!this.isInitialized || !this.db || ids.length === 0) {
			return false;
		}

		try {
			const tx = this.db.transaction('timing_logs', 'readwrite');
			const store = tx.store;

			for (const id of ids) {
				const entry = await store.get(id);
				if (entry) {
					entry.syncStatus = 'synced';
					entry.syncedAt = Date.now();
					await store.put(entry);
				}
			}

			await tx.done;
			return true;
		} catch (error) {
			console.error('Failed to mark logs as synced:', error);
			return false;
		}
	}

	async getPendingSyncLogs(limit: number = 100): Promise<TimingLogEntry[]> {
		return this.queryLogs({
			syncStatus: 'pending',
			limit
		});
	}

	async getSyncStatistics(): Promise<SyncStatistics> {
		if (!this.isInitialized || !this.db) {
			return { total: 0, pending: 0, synced: 0, failed: 0 };
		}

		try {
			const total = await this.db.count('timing_logs');
			const pending = await this.db.countFromIndex('timing_logs', 'syncStatus', IDBKeyRange.only('pending'));
			const synced = await this.db.countFromIndex('timing_logs', 'syncStatus', IDBKeyRange.only('synced'));
			const failed = await this.db.countFromIndex('timing_logs', 'syncStatus', IDBKeyRange.only('failed'));

			return { total, pending, synced, failed };
		} catch (error) {
			console.error('Failed to get sync statistics:', error);
			return { total: 0, pending: 0, synced: 0, failed: 0 };
		}
	}

	async exportLogs(options?: LogQueryOptions): Promise<string> {
		const logs = await this.queryLogs(options);
		return JSON.stringify(logs, null, 2);
	}

	async importLogs(jsonString: string): Promise<number> {
		if (!this.isInitialized || !this.db) {
			return 0;
		}

		try {
			const logs: TimingLogEntry[] = JSON.parse(jsonString);

			const tx = this.db.transaction('timing_logs', 'readwrite');
			const store = tx.store;

			let count = 0;
			for (const log of logs) {
				delete log.id;
				log.syncStatus = 'pending';
				await store.add(log);
				count++;
			}

			await tx.done;
			return count;
		} catch (error) {
			console.error('Failed to import logs:', error);
			return 0;
		}
	}

	async clearAll(): Promise<boolean> {
		if (!this.isInitialized || !this.db) {
			return false;
		}

		try {
			await this.db.clear('timing_logs');
			return true;
		} catch (error) {
			console.error('Failed to clear logs:', error);
			return false;
		}
	}

	close(): void {
		if (this.db) {
			this.db.close();
			this.db = null;
			this.isInitialized = false;
		}
	}

	getStatus(): { initialized: boolean; dbName: string } {
		return {
			initialized: this.isInitialized,
			dbName: DB_NAME
		};
	}
}

export const logHub = new IndexedDBLogHub();
