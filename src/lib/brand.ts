import type { BootstrapPayload } from './api';

// Category photographs from spartanindia.com. Keep custom catalogue uploads intact.
const photos: Record<string, string> = {
  'SPM 100V': 'single-cage-passenger-material-hoists',
  'SPM 200-200L': 'twin-cage-passenger-material-hoists',
  'SPM 150-150L': 'twin-cage-passenger-material-hoists',
  'SBM 42': 'bar-bending-machine-manufacturer',
  'SBM 55V': 'bar-bending-machine-manufacturer',
  'SCM 42': 'bar-cutting-machine-manufacturer',
  'SCM 52V': 'bar-cutting-machine-manufacturer',
  'SRP 80V': 'srp',
  'SRPL 60': 'lift-shaft-rope-suspended-platform',
  'SFL 150': 'firemen-evacuation-lift',
  'SMH 100P': 'rack-and-pinoin-material-hoist',
  'SSB 52': 'spiral-bending',
  'SBM 16V': 'stirrup-bending',
  'SSBS 14': 'scrap-straightening',
};

function photo(model: string, current?: string | null) {
  if (current && !current.startsWith('/src/assets/images/spartan_')) return current;
  return photos[model] ? '/spartan/' + photos[model] + '.webp' : null;
}

export function applyBrand(payload: BootstrapPayload): BootstrapPayload {
  return {
    ...payload,
    employees: payload.employees.map(e => e.id === 'emp-admin' && e.name === 'Rajeshwar Kulkarni'
      ? { ...e, name: 'Dr Vikram Mehta', email: 'marketing@spartanindia.com', phone: '1800 3000 0150' } : e),
    products: payload.products.map(p => {
      const imageUrl = photo(p.model, p.imageUrl);
      if (imageUrl === p.imageUrl) return p;
      return { ...p, imageUrl, imageSourceLabel: imageUrl ? 'Spartan India • Product range photo' : 'Technical illustration' };
    }),
    quotations: payload.quotations.map(q => ({
      ...q, items: q.items.map(i => ({ ...i, imageUrl: photo(i.model, i.imageUrl) })),
    })),
  };
}
