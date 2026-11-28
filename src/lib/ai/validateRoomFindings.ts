import { containsQuantity } from './containsQuantity';

export interface RoomFinding {
  id: string;
  number: number;
  title: string;
  issue: string;
  fix: string;
  category: 'leak' | 'airflow' | 'source' | 'filtration';
  impact: 'high' | 'medium' | 'low';
  cost: 'free' | 'low' | 'medium';
  point: { x: number; y: number }; // normalized 0-1
  completed?: boolean;
}

const VALID_CATEGORIES = new Set(['leak', 'airflow', 'source', 'filtration']);
const VALID_IMPACTS = new Set(['high', 'medium', 'low']);
const VALID_COSTS = new Set(['free', 'low', 'medium']);

/**
 * Gemini is asked for 0–1 fractions but sometimes answers on a 0–100 (percent) or
 * 0–1000 scale, even mixing scales within one point. Each axis is normalised on its own.
 */
export function normalizeCoord(raw: unknown): number | null {
  const v = Number(raw);
  if (raw === null || raw === '' || isNaN(v) || v < 0) return null;
  if (v <= 1) return v;
  if (v <= 100) return v / 100;
  if (v <= 1000) return v / 1000;
  return null;
}

/**
 * Validates room audit findings from the Gemini vision model.
 * Enforces:
 * - Drops invalid findings rather than inventing defaults
 * - No cap at 3 findings
 * - Numbers findings 1..N so markers and list match 1-to-1
 * - Rejects any finding containing unpermitted numeric measurements
 * Returns null if no valid findings remain.
 */
export function validateRoomFindings(data: unknown): RoomFinding[] | null {
  if (!Array.isArray(data)) {
    return null;
  }

  const validFindings: RoomFinding[] = [];

  for (const raw of data as unknown[]) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Record<string, unknown>;

    // Title
    if (typeof item.title !== 'string' || item.title.trim().length === 0) continue;
    const title = item.title.trim();
    if (title.length > 80 || containsQuantity(title)) continue;

    // Issue
    if (typeof item.issue !== 'string' || item.issue.trim().length === 0) continue;
    const issue = item.issue.trim();
    if (issue.length > 200 || containsQuantity(issue)) continue;

    // Fix
    if (typeof item.fix !== 'string' || item.fix.trim().length === 0) continue;
    const fix = item.fix.trim();
    if (fix.length > 200 || containsQuantity(fix)) continue;

    // Category
    const category = typeof item.category === 'string' ? item.category.toLowerCase() : '';
    if (!VALID_CATEGORIES.has(category)) continue;

    // Impact
    const impact = typeof item.impact === 'string' ? item.impact.toLowerCase() : '';
    if (!VALID_IMPACTS.has(impact)) continue;

    // Cost
    const cost = typeof item.cost === 'string' ? item.cost.toLowerCase() : '';
    if (!VALID_COSTS.has(cost)) continue;

    // Point coordinates { x, y } in [0, 1]
    if (!item.point || typeof item.point !== 'object') continue;
    const point = item.point as Record<string, unknown>;
    const x = normalizeCoord(point.x);
    const y = normalizeCoord(point.y);
    if (x === null || y === null) continue;

    validFindings.push({
      id: `fix_${validFindings.length + 1}_${Date.now()}`,
      number: validFindings.length + 1,
      title,
      issue,
      fix,
      category: category as RoomFinding['category'],
      impact: impact as RoomFinding['impact'],
      cost: cost as RoomFinding['cost'],
      point: { x: Number(x.toFixed(3)), y: Number(y.toFixed(3)) },
      completed: false,
    });
  }

  // Renumber to guarantee 1..N matches 1-to-1 with list
  validFindings.forEach((f, idx) => {
    f.number = idx + 1;
  });

  return validFindings.length > 0 ? validFindings : null;
}
