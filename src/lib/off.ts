// Open Food Facts — free, open food database. https://openfoodfacts.org
import type { Food, Nutrients } from '../db'

const FIELDS = 'code,product_name,product_name_en,generic_name,brands,nutriments,serving_size,serving_quantity,quantity'

export interface OffResult {
  food: Omit<Food, 'id' | 'useCount' | 'lastUsed'>
  complete: boolean
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? parseFloat(v) : (v as number)
  return Number.isFinite(n) ? n : undefined
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toFood(p: any): OffResult | null {
  if (!p) return null
  const nm = p.nutriments ?? {}
  let kcal = num(nm['energy-kcal_100g'])
  if (kcal == null) {
    const kj = num(nm['energy-kj_100g']) ?? num(nm['energy_100g'])
    if (kj != null) kcal = kj / 4.184
  }
  const protein = num(nm.proteins_100g)
  const carbs = num(nm.carbohydrates_100g)
  const fat = num(nm.fat_100g)
  const name = (p.product_name_en || p.product_name || p.generic_name || '').trim()
  if (!name) return null
  const per100: Nutrients = {
    kcal: kcal ?? 0,
    protein: protein ?? 0,
    carbs: carbs ?? 0,
    fat: fat ?? 0,
    fibre: num(nm.fiber_100g),
    sugar: num(nm.sugars_100g),
    satFat: num(nm['saturated-fat_100g']),
    salt: num(nm.salt_100g),
  }
  const servingG = num(p.serving_quantity)
  return {
    complete: kcal != null && protein != null && carbs != null && fat != null,
    food: {
      name,
      brand: (p.brands || '').split(',')[0]?.trim() || undefined,
      barcode: p.code,
      per100,
      servingG: servingG && servingG > 0 ? servingG : undefined,
      servingLabel: p.serving_size || undefined,
      source: 'off',
    },
  }
}

export async function lookupBarcode(code: string): Promise<OffResult | 'notfound'> {
  const res = await fetch(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`,
  )
  if (res.status === 404) return 'notfound'
  if (!res.ok) throw new Error(`Food database returned ${res.status}`)
  const j = await res.json()
  if (j.status !== 1 && j.status !== 'success') return 'notfound'
  return toFood(j.product) ?? 'notfound'
}

export async function searchFoods(q: string): Promise<OffResult[]> {
  // UK-first search; Open Food Facts asks apps to keep searches to a few per minute,
  // so the app searches only when you press Search.
  const params = new URLSearchParams({
    search_terms: q,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '30',
    sort_by: 'unique_scans_n',
    fields: FIELDS,
  })
  const res = await fetch(`https://uk.openfoodfacts.org/cgi/search.pl?${params}`)
  if (!res.ok) throw new Error(`Food database returned ${res.status}`)
  const j = await res.json()
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return (j.products ?? []).map(toFood).filter((x: OffResult | null): x is OffResult => !!x)
}
