import { useCallback, useMemo, useEffect } from 'react';
import { useLocalStorage } from './useLocalStorage';
import { STORAGE_KEYS } from '../utils/storage';
import { supabase } from '../utils/supabaseClient';

export interface BrainActivity {
  selected: boolean;
  duration: number;
  withWho: string;
}

export interface CogengageLogData {
  id?: string;

  brainActivities: {
    brainTrainingProgram: BrainActivity;
    puzzlesAndBrainGames: BrainActivity;
    newLearnedSkill: BrainActivity;
    socialActivity: BrainActivity;
    mindBodyActivity: BrainActivity;
  };

  people: string;
  date: string;
}

export interface CogengageLogsStorage {
  logs: CogengageLogData[];
}

export interface CogengageStats {
  totalLogs: number;
  totalDuration: number;
  averageDuration: number;
  currentStreak: number;
  last7Days: CogengageLogData[];
}

/* ── Supabase sync helpers ─────────────────────────────── */

function toCogengageLogRow(
  log: CogengageLogData,
  userId: string
) {
  return {
    local_id: log.id,
    user_id: userId,
    date: log.date,
    people: log.people,
    brain_activities: log.brainActivities,
  };
}

async function syncAddToSupabase(log: CogengageLogData) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const { error } = await supabase
      .from('cogengage_logs')
      .upsert(toCogengageLogRow(log, user.id), {
        onConflict: 'user_id,local_id',
      });

    if (error) throw error;
  } catch (e) {
    console.warn('cogengage_logs sync failed:', e);
  }
}

async function syncUpdateToSupabase(
  id: string,
  updates: Partial<CogengageLogData>
) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const patch: Record<string, unknown> = {};

    if (updates.date !== undefined) {
      patch.date = updates.date;
    }

    if (updates.people !== undefined) {
      patch.people = updates.people;
    }

    if (updates.brainActivities !== undefined) {
      patch.brain_activities = updates.brainActivities;
    }

    if (Object.keys(patch).length > 0) {
      const { error } = await supabase
        .from('cogengage_logs')
        .update(patch)
        .eq('local_id', id)
        .eq('user_id', user.id);

      if (error) throw error;
    }
  } catch (e) {
    console.warn('cogengage_logs update sync failed:', e);
  }
}

async function syncDeleteFromSupabase(id: string) {
  try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const { error } = await supabase
      .from('cogengage_logs')
      .delete()
      .eq('local_id', id)
      .eq('user_id', user.id);

    if (error) throw error;
  } catch (e) {
    console.warn('cogengage_logs delete sync failed:', e);
  }
}

/* ── Hook ──────────────────────────────────────────────── */

export function useCogengageLogs() {
  const [storage, setStorage] =
    useLocalStorage<CogengageLogsStorage>(
      STORAGE_KEYS.COGENGAGE_LOGS,
      { logs: [] }
    );

  // On mount: push unsynced local logs to Supabase
  useEffect(() => {
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) return;

      const { data: existing, error } = await supabase
        .from('cogengage_logs')
        .select('local_id')
        .eq('user_id', user.id);

      if (error) {
        console.warn('Failed to fetch cogengage logs:', error);
        return;
      }

      const syncedIds = new Set(
        (existing ?? []).map(
          (r: { local_id: string }) => r.local_id
        )
      );

      const unsynced = storage.logs.filter(
        (log) => log.id && !syncedIds.has(log.id)
      );

      for (const log of unsynced) {
        await syncAddToSupabase(log);
      }
    })();

  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addCogengageLog = useCallback(
    (logData: Omit<CogengageLogData, 'id'>) => {
      const newLog: CogengageLogData = {
        ...logData,
        id: generateId(),
      };

      setStorage((prev) => ({
        logs: [newLog, ...prev.logs].sort(
          (a, b) =>
            new Date(b.date).getTime() -
            new Date(a.date).getTime()
        ),
      }));

      syncAddToSupabase(newLog);

      return newLog;
    },
    [setStorage]
  );

  const updateCogengageLog = useCallback(
    (id: string, updates: Partial<CogengageLogData>) => {
      setStorage((prev) => ({
        logs: prev.logs.map((log) =>
          log.id === id ? { ...log, ...updates } : log
        ),
      }));

      syncUpdateToSupabase(id, updates);
    },
    [setStorage]
  );

  const deleteCogengageLog = useCallback(
    (id: string) => {
      setStorage((prev) => ({
        logs: prev.logs.filter((log) => log.id !== id),
      }));

      syncDeleteFromSupabase(id);
    },
    [setStorage]
  );

  const getLogsByDateRange = useCallback(
    (startDate: Date, endDate: Date) =>
      storage.logs.filter((log) => {
        const d = new Date(log.date);
        return d >= startDate && d <= endDate;
      }),
    [storage.logs]
  );

  const getLastNDays = useCallback(
    (days: number) => {
      const end = new Date();
      const start = new Date();
      start.setDate(start.getDate() - days);

      return getLogsByDateRange(start, end);
    },
    [getLogsByDateRange]
  );

  const stats: CogengageStats = useMemo(() => {
    const logs = storage.logs;

    if (logs.length === 0) {
      return {
        totalLogs: 0,
        totalDuration: 0,
        averageDuration: 0,
        currentStreak: 0,
        last7Days: [],
      };
    }

    const totalDuration = logs.reduce((total, log) => {
      return total + Object.values(log.brainActivities).reduce(
        (sum, activity) =>
          sum + (activity.selected ? activity.duration : 0),
        0
      );
    }, 0);

    const totalLogs = logs.length;

    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 7);

    return {
      totalLogs,
      totalDuration,
      averageDuration:
        Math.round((totalDuration / totalLogs) * 10) / 10,
      currentStreak: calculateCurrentStreak(logs),
      last7Days: logs.filter((log) => {
        const d = new Date(log.date);
        return d >= start && d <= end;
      }),
    };
  }, [storage.logs]);

  const clearAllLogs = useCallback(
    () => setStorage({ logs: [] }),
    [setStorage]
  );

  const exportLogs = useCallback(
    () => JSON.stringify(storage.logs, null, 2),
    [storage.logs]
  );

  return {
    cogengageLogs: storage.logs,
    stats,
    addCogengageLog,
    updateCogengageLog,
    deleteCogengageLog,
    clearAllLogs,
    getLogsByDateRange,
    getLastNDays,
    exportLogs,
  };
}

/* ── Helpers ───────────────────────────────────────────── */

function calculateCurrentStreak(
  logs: CogengageLogData[]
): number {
  if (!logs.length) return 0;

  const sorted = [...logs].sort(
    (a, b) =>
      new Date(b.date).getTime() -
      new Date(a.date).getTime()
  );

  let streak = 0;
  const cur = new Date();
  cur.setHours(0, 0, 0, 0);

  for (const log of sorted) {
    const d = new Date(log.date);
    d.setHours(0, 0, 0, 0);

    const diff = Math.floor(
      (cur.getTime() - d.getTime()) / 86400000
    );

    if (diff === streak) {
      streak++;
      cur.setTime(d.getTime());
    } else if (diff > streak) {
      break;
    }
  }

  return streak;
}

function generateId(): string {
  return `cogengage_${Date.now()}_${Math.random()
    .toString(36)
    .substr(2, 9)}`;
}