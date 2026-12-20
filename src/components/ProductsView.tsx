import React, { useMemo, useState } from 'react';
import { Search, Plus, X, FileText, ExternalLink, Calculator } from 'lucide-react';
import type { DivisionFilter, Product, ProductCategory } from '../types';
import { api, type ApiContext, type BootstrapPayload } from '../lib/api';
import { filterProducts, formatInr } from '../lib/crmLogic';
import { ProductMedia } from './MachinerySchematic';
import { LiftCalculatorModal } from './LiftCalculatorModal';

interface ProductsViewProps {
  data: BootstrapPayload;
  activeDivision?: DivisionFilter;
  ctx: ApiContext;
  onRefresh: () => Promise<void>;
  onQuoteProduct: (product: Product, configNote?: string) => void;
}

const CATEGORIES: ('All' | ProductCategory)[] = [
  'All',
  'Passenger & Material Hoists',
  'Bar Bending Machines',
  'Bar Cutting Machines',
  'Rope Suspended Platforms',
  'Fire Evacuation Lifts',
  'Concrete Placer Booms',
  'Multifunctional Hoists',
  'Spiral Bending Machines',
  'Stirrup Bending Machines',
  'Scrap Bar Straightening',
];

export const ProductsView: React.FC<ProductsViewProps> = ({ data, activeDivision = 'All Divisions', ctx, onRefresh, onQuoteProduct }) => {
  const [category, setCategory] = useState<string>('All');
  const [query, setQuery] = useState('');
  const [activeProduct, setActiveProduct] = useState<Product | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showCalc, setShowCalc] = useState(false);

  // Add/Edit state
  const [model, setModel] = useState('');
  const [name, setName] = useState('');
  const [newCat, setNewCat] = useState<ProductCategory>('Passenger & Material Hoists');
  const [capacity, setCapacity] = useState('');
  const [basePriceInr, setBasePriceInr] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [formErr, setFormErr] = useState('');

  const [editPhotoUrl, setEditPhotoUrl] = useState('');

  const filtered = useMemo(
    () => filterProducts(data.products, query, category),
    [data.products, query, category]
  );

  const isAdmin = ['super_admin', 'management'].includes(ctx.role);
  const currentProduct = activeProduct
    ? data.products.find((p) => p.id === activeProduct.id) ?? null
    : null;

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setFormErr('');
    if (!model.trim() || !name.trim()) {
      setFormErr('Model code and product name are required.');
      return;
    }
    try {
      await api.createProduct(
        { model, name, category: newCat, capacity, basePriceInr: Number(basePriceInr) || 0, imageUrl },
        ctx
      );
      setShowAdd(false);
      setModel('');
      setName('');
      setCapacity('');
      setBasePriceInr('');
      setImageUrl('');
      await onRefresh();
    } catch (err: any) {
      setFormErr(err.message);
    }
  }

  async function handleUpdateImage() {
    if (!currentProduct || !editPhotoUrl.trim()) return;
    await api.updateProduct(currentProduct.id, { imageUrl: editPhotoUrl.trim() }, ctx);
    setEditPhotoUrl('');
    await onRefresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Machinery Catalogue</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {data.products.length} configured models grounded in official Spartan India specifications (spartanindia.com).
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCalc(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Calculator className="h-4 w-4 text-[#C8102E]" />
            Lift Calculator
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white hover:bg-[#A60D26]"
            >
              <Plus className="h-4 w-4" />
              Add Machinery
            </button>
          )}
        </div>
      </div>

      {/* Category & Search Toolbar */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search model (SPM 100V, SBM 42, SPB 18S)..."
            aria-label="Search products"
            className="h-9 w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 text-xs focus:border-[#C8102E] focus:outline-none"
          />
        </div>
        <select
          aria-label="Filter machinery category"
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-md border border-slate-300 bg-white px-3 text-xs font-medium text-slate-700"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>{c === 'All' ? 'All Categories' : c}</option>
          ))}
        </select>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {filtered.map((product) => (
          <article
            key={product.id}
            className="group flex flex-col rounded-lg border border-slate-200 bg-white overflow-hidden hover:border-slate-300 transition-colors"
          >
            <button
              type="button"
              onClick={() => setActiveProduct(product)}
              className="text-left block w-full"
            >
              <ProductMedia product={product} className="aspect-[4/3] w-full" />
            </button>
            <div className="p-4 flex flex-col flex-1">
              <div className="text-[11px] text-slate-500">
                {product.category} · {product.availability}
              </div>
              <button
                type="button"
                onClick={() => setActiveProduct(product)}
                className="text-left mt-1"
              >
                <h2 className="text-base font-semibold text-slate-900 group-hover:text-[#C8102E] transition-colors">
                  {product.model} — {product.name}
                </h2>
              </button>
              <div className="mt-1.5 font-mono text-[11px] text-slate-600 truncate">
                {[product.capacity, ...product.specs.slice(0, 1).map((s) => s.value)].filter(Boolean).join(' · ')}
              </div>
              <p className="text-xs text-slate-500 mt-1 line-clamp-2 flex-1">
                {product.shortTagline}
              </p>
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-end justify-between">
                <div>
                  <div className="text-[11px] text-slate-400">List Price (Ex-GST)</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatInr(ctx.role === 'dealer' ? product.dealerPriceInr : product.basePriceInr)}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setActiveProduct(product)}
                    className="h-8 rounded border border-slate-300 px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Specs
                  </button>
                  <button
                    type="button"
                    onClick={() => onQuoteProduct(product)}
                    className="h-8 rounded bg-[#C8102E] px-3 text-xs font-medium text-white hover:bg-[#A60D26]"
                  >
                    Quote
                  </button>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>

      {/* Product Detail Drawer */}
      {currentProduct && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" role="dialog" aria-modal="true">
          <div className="h-full w-full max-w-2xl bg-white border-l border-slate-200 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-start justify-between border-b border-slate-200 px-6 py-4">
              <div>
                <div className="text-xs text-slate-500">
                  {currentProduct.category} · HSN {currentProduct.hsnCode}
                </div>
                <h2 className="text-xl font-semibold text-slate-900 mt-0.5">
                  {currentProduct.model} — {currentProduct.name}
                </h2>
              </div>
              <button type="button" onClick={() => setActiveProduct(null)} aria-label="Close product detail" className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-6 space-y-6 text-xs">
              <div className="rounded-lg overflow-hidden border border-slate-200">
                <ProductMedia product={currentProduct} className="aspect-[16/10] w-full" />
                <div className="bg-slate-50 px-4 py-2 text-[11px] text-slate-500 flex items-center justify-between">
                  <span>{currentProduct.imageSourceLabel}</span>
                  <a
                    href={currentProduct.specSourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[#C8102E] hover:underline"
                  >
                    spartanindia.com <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4 border border-slate-200 rounded-lg p-4 bg-white">
                <div>
                  <div className="text-slate-500">Capacity</div>
                  <div className="font-semibold text-slate-900 mt-0.5">{currentProduct.capacity}</div>
                </div>
                <div>
                  <div className="text-slate-500">List Price (Ex-GST)</div>
                  <div className="font-mono font-semibold text-slate-900 mt-0.5 tabular-nums">
                    {formatInr(currentProduct.basePriceInr)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">Availability / Lead Time</div>
                  <div className="font-semibold text-slate-900 mt-0.5">
                    {currentProduct.availability} ({currentProduct.leadTimeDays} days)
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-sm font-semibold text-slate-900 mb-2">Technical Specifications</h3>
                <div className="border border-slate-200 rounded-lg overflow-hidden divide-y divide-slate-100">
                  {currentProduct.specs.map((sp) => (
                    <div key={sp.label} className="grid grid-cols-2 px-4 py-2.5">
                      <span className="text-slate-500">{sp.label}</span>
                      <span className="font-medium text-slate-900 font-mono text-right">{sp.value}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Applications</h3>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    {currentProduct.applications.map((a) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Accessories & Options</h3>
                  <ul className="list-disc pl-4 text-slate-700 space-y-1">
                    {currentProduct.accessories.map((a) => <li key={a}>{a}</li>)}
                  </ul>
                </div>
              </div>

              {currentProduct.relatedSpareIds.length > 0 && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Compatible OEM Spare Parts</h3>
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {currentProduct.relatedSpareIds.map((id) => {
                      const sp = data.spareParts.find((s) => s.id === id);
                      if (!sp) return null;
                      return (
                        <div key={sp.id} className="flex items-center justify-between px-4 py-2.5">
                          <div>
                            <div className="font-medium text-slate-900">{sp.name}</div>
                            <div className="font-mono text-[11px] text-slate-500">{sp.sku} · Stock: {sp.stockQty}</div>
                          </div>
                          <span className="font-mono text-slate-800">{formatInr(sp.unitPriceInr)}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center gap-2.5">
                  <FileText className="h-5 w-5 text-[#C8102E]" />
                  <div>
                    <div className="font-semibold text-slate-900">{currentProduct.brochureName}</div>
                    <div className="text-[11px] text-slate-500">Official technical datasheet reference</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="rounded border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
                >
                  Print Spec Sheet
                </button>
              </div>

              {isAdmin && (
                <div className="border-t border-slate-200 pt-4 space-y-2">
                  <label className="block font-semibold text-slate-900">Replace Official Product Photograph (URL)</label>
                  <div className="flex gap-2">
                    <input
                      value={editPhotoUrl}
                      onChange={(e) => setEditPhotoUrl(e.target.value)}
                      placeholder="https://spartanindia.com/.../machine.jpg"
                      className="h-9 flex-1 rounded-md border border-slate-300 px-3"
                    />
                    <button
                      type="button"
                      onClick={handleUpdateImage}
                      className="h-9 rounded-md bg-slate-900 px-4 text-xs font-medium text-white hover:bg-slate-800"
                    >
                      Save Photo
                    </button>
                  </div>
                </div>
              )}
            </div>
            <div className="border-t border-slate-200 px-6 py-3.5 bg-slate-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setActiveProduct(null)}
                className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  onQuoteProduct(currentProduct);
                  setActiveProduct(null);
                }}
                className="h-9 rounded-md bg-[#C8102E] px-5 text-xs font-semibold text-white hover:bg-[#A60D26]"
              >
                Add to Quotation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Add Product Modal */}
      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true">
          <form onSubmit={handleCreateProduct} className="w-full max-w-md rounded-lg border border-slate-200 bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
              <h2 className="text-base font-semibold text-slate-900">Add Machinery Model</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="text-slate-400 hover:text-slate-700">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-5 space-y-3 text-xs">
              {formErr && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-red-700">{formErr}</div>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Model Code *</label>
                  <input value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. SPM 250-250V" className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Base Price (₹)</label>
                  <input type="number" value={basePriceInr} onChange={(e) => setBasePriceInr(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3 font-mono" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Product Name *</label>
                <input value={name} onChange={(e) => setName(e.target.value)} className="h-9 w-full rounded-md border border-slate-300 px-3" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Category</label>
                  <select value={newCat} onChange={(e) => setNewCat(e.target.value as ProductCategory)} className="h-9 w-full rounded-md border border-slate-300 px-2 bg-white">
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Capacity</label>
                  <input value={capacity} onChange={(e) => setCapacity(e.target.value)} placeholder="e.g. 2.5 Ton / Cage" className="h-9 w-full rounded-md border border-slate-300 px-3" />
                </div>
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Official Photo URL (optional)</label>
                <input value={imageUrl} onChange={(e) => setImageUrl(e.target.value)} placeholder="Leave blank for labeled CAD placeholder" className="h-9 w-full rounded-md border border-slate-300 px-3" />
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-5 py-3">
              <button type="button" onClick={() => setShowAdd(false)} className="h-9 rounded-md border border-slate-300 bg-white px-4 text-xs font-medium text-slate-700">Cancel</button>
              <button type="submit" className="h-9 rounded-md bg-[#C8102E] px-4 text-xs font-semibold text-white">Save Model</button>
            </div>
          </form>
        </div>
      )}
      <LiftCalculatorModal
        open={showCalc}
        onClose={() => setShowCalc(false)}
        products={data.products}
        defaultDivision={activeDivision === 'Fire Evacuation Lifts' ? 'Fire Evacuation Lifts' : 'Construction Machinery'}
        onApplyProduct={(product, note) => onQuoteProduct(product, note)}
      />
    </div>
  );
};
