import AsyncStorage from '@react-native-async-storage/async-storage';
import { ApiError } from '@workspace/api-client-react';

/**
 * Offline-tolerant checkpoint photo capture queue.
 *
 * When a checkpoint photo is captured without connectivity, the capture is
 * persisted here (AsyncStorage, survives app kill) instead of being lost.
 * `flushQueue` is called opportunistically — on the active-quest screen
 * mounting/regaining focus, and right before "Complete" is allowed to
 * proceed — to sync anything that queued up while offline.
 */

const STORAGE_KEY = 'sidequest_pending_captures';

export interface PendingCapture {
  questId: number;
  checkpointId: number;
  photoBase64: string;
  queuedAt: number;
}

export async function getQueue(): Promise<PendingCapture[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PendingCapture[]) : [];
  } catch {
    return [];
  }
}

async function saveQueue(queue: PendingCapture[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
}

/** Queues a capture, replacing any existing pending entry for the same checkpoint. */
export async function enqueueCapture(item: PendingCapture): Promise<void> {
  const queue = await getQueue();
  const next = queue.filter((q) => q.checkpointId !== item.checkpointId);
  next.push(item);
  await saveQueue(next);
}

export async function removeCapture(checkpointId: number): Promise<void> {
  const queue = await getQueue();
  await saveQueue(queue.filter((q) => q.checkpointId !== checkpointId));
}

export async function getPendingForQuest(questId: number): Promise<PendingCapture[]> {
  const queue = await getQueue();
  return queue.filter((q) => q.questId === questId);
}

/**
 * Attempts to sync every queued capture. A network failure leaves the item
 * queued for next time; a server error (ApiError — request reached the
 * server but was rejected) removes it, since retrying an identical request
 * forever wouldn't help.
 */
export async function flushQueue(
  captureFn: (questId: number, checkpointId: number, photoBase64: string) => Promise<unknown>,
): Promise<{ synced: number[]; stillPending: number[] }> {
  const queue = await getQueue();
  const synced: number[] = [];
  const stillPending: number[] = [];

  for (const item of queue) {
    try {
      await captureFn(item.questId, item.checkpointId, item.photoBase64);
      synced.push(item.checkpointId);
    } catch (e) {
      if (e instanceof ApiError) {
        // Server rejected it outright — drop it rather than retry forever.
        synced.push(item.checkpointId);
      } else {
        stillPending.push(item.checkpointId);
      }
    }
  }

  if (synced.length > 0) {
    const remaining = await getQueue();
    await saveQueue(remaining.filter((q) => !synced.includes(q.checkpointId)));
  }

  return { synced, stillPending };
}
