import { useCallback, useMemo, useEffect } from 'react';
import { useLocalStorage } from './useLocalStorage';
import { STORAGE_KEYS } from '../utils/storage';
import { supabase } from '../utils/supabaseClient';

export interface DietLogData {
  id?: string;

  people: string;

  leafyGreens: number;
  vegetables: number;
  berries: number;
  nuts: number;
  wholeGrains: number;
  seafood: number;
  beans: number;
  chickenOrTurkey: number;
  cheese: number;
  processedMeat: number;
  friedFood: number;
  sweets: number;
  wine: number;

  wakeUp: string;
  firstMealTime: string;
  lastSnack: string;
  bedTime: string;
  consumeCal: boolean;

  date: string;
}

export interface DietLogsStorage {
  logs: DietLogData[];
}

export interface DietStats {
  totalLogs: number;
  averageLeafyGreens: number;
  averageVegetables: number;
  averageBerries: number;
  averageNuts: number;
  averageWholeGrains: number;
  averageSeafood: number;
  averageBeans: number;
  averageChickenOrTurkey: number;
  averageCheese: number;
  averageProcessedMeat: number;
  averageFriedFood: number;
  averageSweets: number;
  averageWine: number;
  last7Days: DietLogData[];
}

/* ── Supabase sync helpers ─────────────────────────────────── */

function toNumber(value: unknown): number {
  return parseInt(String(value), 10) || 0;
}

function toBoolean(value: unknown): boolean {
  return value === true || value === 'true';
}

function toDietLogRow(log: DietLogData, userId: string) {
  return {
    local_id: log.id,
    user_id: userId,
    people: log.people,

    leafyGreens: toNumber(log.leafyGreens),
    vegetables: toNumber(log.vegetables),
    berries: toNumber(log.berries),
    nuts: toNumber(log.nuts),
    wholeGrains: toNumber(log.wholeGrains),
    seafood: toNumber(log.seafood),
    beans: toNumber(log.beans),
    chickenOrTurkey: toNumber(log.chickenOrTurkey),
    cheese: toNumber(log.cheese),
    processedMeat: toNumber(log.processedMeat),
    friedFood: toNumber(log.friedFood),
    sweets: toNumber(log.sweets),
    wine: toNumber(log.wine),

    wakeUp: log.wakeUp,
    firstMealTime: log.firstMealTime,
    lastSnack: log.lastSnack,
    bedTime: log.bedTime,
    consumeCal: toBoolean(log.consumeCal),

    date: log.date,
  };
}

async function syncAddToSupabase(log: DietLogData) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from('diet_logs')
      .upsert(toDietLogRow(log, user.id), {
        onConflict: 'user_id,local_id',
      });

    if (error) throw error;
  } catch (e) {
    console.warn('diet_logs sync failed:', e);
  }
}



const DIET_LOG_FIELD_MAP: Partial<Record<keyof DietLogData, string>> = {
  people: 'people',

  leafyGreens: 'leafyGreens',
  vegetables: 'vegetables',
  berries: 'berries',
  nuts: 'nuts',
  wholeGrains: 'wholeGrains',
  seafood: 'seafood',
  beans: 'beans',
  chickenOrTurkey: 'chickenOrTurkey',
  cheese: 'cheese',
  processedMeat: 'processedMeat',
  friedFood: 'friedFood',
  sweets: 'sweets',
  wine: 'wine',

  wakeUp: 'wakeUp',
  firstMealTime: 'firstMealTime',
  lastSnack: 'lastSnack',
  bedTime: 'bedTime',
  consumeCal: 'consumeCal',

  date: 'date',
};

function buildPatch(
  updates: Partial<DietLogData>,
  fieldMap: Partial<Record<keyof DietLogData, string>>,
): Record<string, unknown> {
  const patch: Record<string, unknown> = {};

  (Object.keys(updates) as (keyof DietLogData)[]).forEach((key) => {
    if (updates[key] === undefined) return;

    const column = fieldMap[key];
    //if (column) patch[column] = updates[key];
    if (column) {
      patch[column] = key === 'consumeCal' ? toBoolean(updates[key]) : updates[key];
    }
  });

  return patch;
}

async function syncUpdateToSupabase(
  id: string,
  updates: Partial<DietLogData>
) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const patch = buildPatch(updates, DIET_LOG_FIELD_MAP);

    if (Object.keys(patch).length) {
      const { error } = await supabase
        .from('diet_logs')
        .update(patch)
        .eq('local_id', id)
        .eq('user_id', user.id);

      if (error) throw error;
    }
  } catch (e) {
    console.warn('diet_logs update sync failed:', e);
  }
}

async function syncDeleteFromSupabase(id: string) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from('diet_logs')
      .delete()
      .eq('local_id', id)
      .eq('user_id', user.id);

    if (error) throw error;
  } catch (e) {
    console.warn('diet_logs delete sync failed:', e);
  }
}

/* ── Hook ──────────────────────────────────────────────────── */

export function useDietLogs() {
  const [storage, setStorage] = useLocalStorage<DietLogsStorage>(
    STORAGE_KEYS.DIET_LOGS,
    { logs: [] }
  );

  // On mount: push any unsynced local logs to Supabase
  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: existing } = await supabase
        .from('diet_logs')
        .select('local_id')
        .eq('user_id', user.id);

      const syncedIds = new Set(
        (existing ?? []).map((r: { local_id: string }) => r.local_id)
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

  const addDietLog = useCallback(
    (logData: Omit<DietLogData, 'id'>) => {
      const newLog: DietLogData = {
        ...logData,
        id: generateId(),
      };

      setStorage((prev) => ({
        logs: [newLog, ...prev.logs].sort(
          (a, b) =>
            new Date(b.date).getTime() - new Date(a.date).getTime()
        ),
      }));

      syncAddToSupabase(newLog);

      return newLog;
    },
    [setStorage]
  );

  const updateDietLog = useCallback(
    (id: string, updates: Partial<DietLogData>) => {
      setStorage((prev) => ({
        logs: prev.logs.map((log) =>
          log.id === id ? { ...log, ...updates } : log
        ),
      }));

      syncUpdateToSupabase(id, updates);
    },
    [setStorage]
  );

  const deleteDietLog = useCallback(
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

  const stats: DietStats = useMemo(() => {
    const logs = storage.logs;

    if (logs.length === 0) {
      return {
        totalLogs: 0,
        averageLeafyGreens: 0,
        averageVegetables: 0,
        averageBerries: 0,
        averageNuts: 0,
        averageWholeGrains: 0,
        averageSeafood: 0,
        averageBeans: 0,
        averageChickenOrTurkey: 0,
        averageCheese: 0,
        averageProcessedMeat: 0,
        averageFriedFood: 0,
        averageSweets: 0,
        averageWine: 0,
        last7Days: [],
      };
    }

    const average = (key: keyof DietLogData) =>
      Math.round(
        (logs.reduce(
          (sum, log) => sum + (Number(log[key]) || 0),
          0
        ) / logs.length) * 10
      ) / 10;

    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - 7);

    return {
      totalLogs: logs.length,

      averageLeafyGreens: average('leafyGreens'),
      averageVegetables: average('vegetables'),
      averageBerries: average('berries'),
      averageNuts: average('nuts'),
      averageWholeGrains: average('wholeGrains'),
      averageSeafood: average('seafood'),
      averageBeans: average('beans'),
      averageChickenOrTurkey: average('chickenOrTurkey'),
      averageCheese: average('cheese'),
      averageProcessedMeat: average('processedMeat'),
      averageFriedFood: average('friedFood'),
      averageSweets: average('sweets'),
      averageWine: average('wine'),

      last7Days: logs.filter((log) => {
        const d = new Date(log.date);
        return d >= start && d <= end;
      }),
    };
  }, [storage.logs]);

  const getChartData = useCallback(
    (days = 7) => {
      const logs = getLastNDays(days);
      const end = new Date();

      return Array.from({ length: days }, (_, i) => {
        const date = new Date(end);
        date.setDate(date.getDate() - (days - 1 - i));

        const dateStr = date.toISOString().split('T')[0];

        const log = logs.find(
          (l) => l.date.split('T')[0] === dateStr
        );

        return {
          id: dateStr,
          date: date.toLocaleDateString('en-US', {
            weekday: 'short',
          }),
          fullDate: dateStr,

          leafyGreens: log?.leafyGreens ?? 0,
          vegetables: log?.vegetables ?? 0,
          berries: log?.berries ?? 0,
          nuts: log?.nuts ?? 0,
          wholeGrains: log?.wholeGrains ?? 0,
          seafood: log?.seafood ?? 0,
          beans: log?.beans ?? 0,
          chickenOrTurkey: log?.chickenOrTurkey ?? 0,
          cheese: log?.cheese ?? 0,
          processedMeat: log?.processedMeat ?? 0,
          friedFood: log?.friedFood ?? 0,
          sweets: log?.sweets ?? 0,
          wine: log?.wine ?? 0,

          hasData: !!log,
        };
      });
    },
    [getLastNDays]
  );

  const clearAllLogs = useCallback(
    () => setStorage({ logs: [] }),
    [setStorage]
  );

  const exportLogs = useCallback(
    () => JSON.stringify(storage.logs, null, 2),
    [storage.logs]
  );

  return {
    dietLogs: storage.logs,
    stats,
    addDietLog,
    updateDietLog,
    deleteDietLog,
    clearAllLogs,
    getLogsByDateRange,
    getLastNDays,
    getChartData,
    exportLogs,
  };
}

function generateId(): string {
  return `diet_${Date.now()}_${Math.random()
    .toString(36)
    .substr(2, 9)}`;
}