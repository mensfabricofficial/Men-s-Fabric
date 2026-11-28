import React, { useEffect, useState } from 'react';
import {
  Save,
  RotateCcw,
  Plus,
  Trash2,
  Printer,
  CheckCircle,
  Eye,
  SlidersHorizontal,
} from 'lucide-react';
import { InvoiceConfig, InvoiceCustomField, Order } from '../types';
import {
  settingsService,
  defaultInvoiceConfig,
  mergeInvoiceConfig,
} from '../services/settingsService';
import { InvoiceSheet } from '../components/common/InvoiceSheet';
import { printElementById } from '../lib/printHelper';
import { useAuth } from '../context/AuthContext';
import { AdminPageHeader } from './AdminLayout';

type DemoPresetKey = 'cod_advance' | 'online_paid' | 'multi_item';

const DEMO_ORDERS: Record<DemoPresetKey, Order> = {
  cod_advance: {
    id: 'demo-cod-001',
    orderNumber: 'SLV-261128-402',
    customerId: 'demo-customer',
    customerName: 'Tariqul Islam',
    customerPhone: '01712-345678',
    customerEmail: 'tariqul@example.com',
    shippingAddress: {
      fullName: 'Tariqul Islam',
      phone: '01712-345678',
      email: 'tariqul@example.com',
      address: 'House 14, Road 6, Block C, Banani',
      thana: 'Banani',
      district: 'Dhaka',
      division: 'Dhaka',
      postCode: '1213',
      notes: 'Please call before delivery',
    },
    items: [
      {
        productId: 'demo-p1',
        productName: 'Selvee Signature Cotton Panjabi',
        productImage: '',
        productCode: 'SLV-PNJ-01',
        size: 'L',
        color: 'Ivory Cream',
        quantity: 1,
        unitPrice: 2850,
        totalPrice: 2850,
      },
      {
        productId: 'demo-p2',
        productName: 'Minimal Tailored Oxford Shirt',
        productImage: '',
        productCode: 'SLV-SH-09',
        size: 'M',
        color: 'Charcoal',
        quantity: 2,
        unitPrice: 1950,
        totalPrice: 3900,
      },
    ],
    subtotal: 6750,
    discount: 500,
    couponCode: 'WELCOME500',
    onlineDiscount: 0,
    deliveryCharge: 70,
    deliveryZone: 'Inside Dhaka City',
    total: 6320,
    paymentMethod: 'cod',
    paymentStatus: 'pending',
    advanceDeliveryPaid: true,
    advanceAmount: 70,
    advanceGateway: 'bkash',
    paymentDetails: {
      method: 'cod',
      senderNumber: '01799-000111',
      transactionId: 'TRX99887766',
    },
    orderStatus: 'confirmed',
    timeline: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  online_paid: {
    id: 'demo-online-002',
    orderNumber: 'SLV-261128-518',
    customerId: 'demo-customer-2',
    customerName: 'Nafis Rahman',
    customerPhone: '01811-223344',
    customerEmail: 'nafis@example.com',
    shippingAddress: {
      fullName: 'Nafis Rahman',
      phone: '01811-223344',
      address: 'Flat 4B, Nasirabad Housing Society',
      thana: 'Panchlaish',
      district: 'Chattogram',
      division: 'Chattogram',
      postCode: '4203',
    },
    items: [
      {
        productId: 'demo-p3',
        productName: 'Linen Atelier Summer Kurta',
        productImage: '',
        productCode: 'SLV-KR-04',
        size: 'XL',
        color: 'Sandstone',
        quantity: 2,
        unitPrice: 2400,
        totalPrice: 4800,
      },
    ],
    subtotal: 4800,
    discount: 0,
    onlineDiscount: 240,
    deliveryCharge: 0,
    freeDeliveryApplied: true,
    deliveryZone: 'Outside Dhaka (Nationwide)',
    total: 4560,
    paymentMethod: 'bkash',
    paymentStatus: 'paid',
    paidAmount: 4560,
    dueAmount: 0,
    paymentDetails: {
      method: 'bkash',
      senderNumber: '01811-223344',
      transactionId: 'BKX44556677',
    },
    orderStatus: 'shipped',
    timeline: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  multi_item: {
    id: 'demo-multi-003',
    orderNumber: 'SLV-261128-629',
    customerId: 'demo-customer-3',
    customerName: 'Farhan Sadik',
    customerPhone: '01911-556677',
    shippingAddress: {
      fullName: 'Farhan Sadik',
      phone: '01911-556677',
      address: '27 Dhanmondi Road 9/A',
      thana: 'Dhanmondi',
      district: 'Dhaka',
      division: 'Dhaka',
      postCode: '1209',
    },
    items: [
      {
        productId: 'demo-p4',
        productName: 'Luxury Jacquard Festive Panjabi',
        productImage: '',
        productCode: 'SLV-FP-12',
        size: 'L',
        color: 'Midnight Black',
        quantity: 1,
        unitPrice: 3650,
        totalPrice: 3650,
      },
      {
        productId: 'demo-p5',
        productName: 'Tailored Slim Fit Chino Trouser',
        productImage: '',
        productCode: 'SLV-TR-03',
        size: '32',
        color: 'Stone Grey',
        quantity: 1,
        unitPrice: 1850,
        totalPrice: 1850,
      },
      {
        productId: 'demo-p6',
        productName: 'Classic Supima Crew T-Shirt',
        productImage: '',
        productCode: 'SLV-TS-08',
        size: 'L',
        color: 'Olive',
        quantity: 2,
        unitPrice: 950,
        totalPrice: 1900,
      },
    ],
    subtotal: 7400,
    discount: 400,
    couponCode: 'FESTIVE400',
    onlineDiscount: 0,
    deliveryCharge: 0,
    freeDeliveryApplied: true,
    deliveryZone: 'Inside Dhaka City',
    total: 7000,
    paymentMethod: 'cod',
    paymentStatus: 'pending',
    orderStatus: 'packed',
    timeline: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
};

const ToggleRow: React.FC<{
  label: string;
  checked: boolean;
  onChange: (next: boolean) => void;
  hint?: string;
}> = ({ label, checked, onChange, hint }) => (
  <label className="flex items-center justify-between gap-3 py-1.5 px-2.5 rounded-lg hover:bg-neutral-50 cursor-pointer transition-colors">
    <div className="min-w-0">
      <span className="text-xs font-semibold text-neutral-800 block">{label}</span>
      {hint && <span className="text-[10px] text-neutral-500 block">{hint}</span>}
    </div>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      className="accent-black w-4 h-4 rounded cursor-pointer shrink-0"
    />
  </label>
);

export const AdminInvoiceDesigner: React.FC = () => {
  const { currentUser } = useAuth();
  const [config, setConfig] = useState<InvoiceConfig>(() =>
    mergeInvoiceConfig(settingsService.getInstantSettings()?.invoiceConfig)
  );
  const [preset, setPreset] = useState<DemoPresetKey>('cod_advance');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  // New custom field draft
  const [newLabel, setNewLabel] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newPlacement, setNewPlacement] = useState<InvoiceCustomField['placement']>('footer');

  useEffect(() => {
    settingsService
      .getSettings()
      .then((s) => setConfig(mergeInvoiceConfig(s.invoiceConfig)))
      .catch(() => {});
  }, []);

  const updateField = <K extends keyof InvoiceConfig>(key: K, value: InvoiceConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLabel.trim() && !newValue.trim()) return;
    const item: InvoiceCustomField = {
      id: `cf-${Date.now().toString(36)}`,
      label: newLabel.trim(),
      value: newValue.trim(),
      placement: newPlacement,
    };
    setConfig((prev) => ({
      ...prev,
      customFields: [...(prev.customFields || []), item],
    }));
    setNewLabel('');
    setNewValue('');
  };

  const handleDeleteCustomField = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      customFields: (prev.customFields || []).filter((f) => f.id !== id),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedNotice(false);
    try {
      await settingsService.updateSettings({ invoiceConfig: config });
      if (currentUser) {
        settingsService
          .logAdminAction(
            currentUser.uid,
            currentUser.email || '',
            'UPDATE_INVOICE_TEMPLATE',
            'invoiceConfig',
            'Updated A4 invoice fields & template layout'
          )
          .catch(() => {});
      }
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 3500);
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setConfig({ ...defaultInvoiceConfig, customFields: [] });
  };

  return (
    <div className="space-y-5">
      <AdminPageHeader
        title="Demo Invoice Designer"
        subtitle="Preview a live A4 demo invoice and add, remove, or edit what fields appear on all customer invoices."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="px-3 py-2 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              onClick={() => printElementById('demo-printable-invoice', 'DEMO-INVOICE', 'a4')}
              className="px-3.5 py-2 bg-white border border-neutral-300 hover:border-black text-neutral-900 rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Test Print</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 bg-black hover:bg-neutral-800 text-white rounded-lg text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50 transition-colors"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving...' : 'Save Invoice Layout'}</span>
            </button>
          </div>
        }
      />

      {savedNotice && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span className="font-semibold">
            Invoice layout saved! All customer &amp; admin A4 invoices now reflect these fields live.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-[370px_1fr] gap-5 items-start">
        {/* LEFT COLUMN: Add / Delete / Toggle Controls */}
        <div className="bg-white border border-neutral-200 rounded-xl p-4 sm:p-5 space-y-5 shadow-xs text-xs xl:sticky xl:top-6 xl:max-h-[calc(100vh-140px)] xl:overflow-y-auto">
          <div className="flex items-center gap-2 pb-2.5 border-b border-neutral-200">
            <SlidersHorizontal className="w-4 h-4 text-neutral-800" />
            <h2 className="font-extrabold uppercase tracking-wider text-neutral-900 text-xs">
              Invoice Elements (Add / Remove)
            </h2>
          </div>

          {/* 1. Header & Branding */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 px-1">
              Header &amp; Brand
            </p>
            <div className="px-2 pb-1.5">
              <label className="block text-[10px] font-bold uppercase text-neutral-500 mb-1">
                Invoice Title
              </label>
              <input
                type="text"
                value={config.invoiceTitle}
                onChange={(e) => updateField('invoiceTitle', e.target.value)}
                placeholder="Invoice"
                className="w-full px-3 py-1.5 bg-neutral-50 border border-neutral-300 rounded-lg text-xs font-semibold focus:outline-none focus:border-black"
              />
            </div>
            <ToggleRow label="Brand Logo" checked={config.showLogo} onChange={(v) => updateField('showLogo', v)} />
            <ToggleRow label="Store Address" checked={config.showStoreAddress} onChange={(v) => updateField('showStoreAddress', v)} />
            <ToggleRow label="Store Phone" checked={config.showStorePhone} onChange={(v) => updateField('showStorePhone', v)} />
            <ToggleRow label="Store Email" checked={config.showStoreEmail} onChange={(v) => updateField('showStoreEmail', v)} />
            <ToggleRow label="Status Tag (COD / Paid)" checked={config.showStatusBadge} onChange={(v) => updateField('showStatusBadge', v)} />
            <ToggleRow label="Scannable Barcode" checked={config.showBarcode} onChange={(v) => updateField('showBarcode', v)} />
          </div>

          {/* 2. Metadata Strip */}
          <div className="space-y-1 pt-3 border-t border-neutral-200">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 px-1">
              Order Metadata Row
            </p>
            <ToggleRow label="Order Reference (#)" checked={config.showOrderRef} onChange={(v) => updateField('showOrderRef', v)} />
            <ToggleRow label="Issue Date" checked={config.showIssueDate} onChange={(v) => updateField('showIssueDate', v)} />
            <ToggleRow label="Issue Time" checked={config.showIssueTime} onChange={(v) => updateField('showIssueTime', v)} />
            <ToggleRow label="Order Status" checked={config.showOrderStatus} onChange={(v) => updateField('showOrderStatus', v)} />
            <ToggleRow label="Destination / Delivery Zone" checked={config.showDeliveryZone} onChange={(v) => updateField('showDeliveryZone', v)} />
          </div>

          {/* 3. Customer & Payment Block */}
          <div className="space-y-1 pt-3 border-t border-neutral-200">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 px-1">
              Customer &amp; Payment
            </p>
            <ToggleRow label="Customer Phone" checked={config.showCustomerPhone} onChange={(v) => updateField('showCustomerPhone', v)} />
            <ToggleRow label="Customer Email" checked={config.showCustomerEmail} onChange={(v) => updateField('showCustomerEmail', v)} />
            <ToggleRow label="Shipping Address" checked={config.showShippingAddress} onChange={(v) => updateField('showShippingAddress', v)} />
            <ToggleRow label="Customer Note" checked={config.showCustomerNote} onChange={(v) => updateField('showCustomerNote', v)} />
            <ToggleRow label="Payment Method" checked={config.showPaymentMethod} onChange={(v) => updateField('showPaymentMethod', v)} />
            <ToggleRow label="Payment Status" checked={config.showPaymentStatus} onChange={(v) => updateField('showPaymentStatus', v)} />
            <ToggleRow label="Currency Line (BDT)" checked={config.showCurrency} onChange={(v) => updateField('showCurrency', v)} />
            <ToggleRow
              label="Sender Phone Number"
              hint="Usually hidden on minimal invoices"
              checked={config.showSenderNumber}
              onChange={(v) => updateField('showSenderNumber', v)}
            />
            <ToggleRow
              label="Transaction ID (TrxID)"
              hint="Usually hidden on minimal invoices"
              checked={config.showTransactionId}
              onChange={(v) => updateField('showTransactionId', v)}
            />
            <ToggleRow label="Complimentary Delivery Tag" checked={config.showDeliveryBenefit} onChange={(v) => updateField('showDeliveryBenefit', v)} />
          </div>

          {/* 4. Items Table & Totals */}
          <div className="space-y-1 pt-3 border-t border-neutral-200">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 px-1">
              Items Table &amp; Totals
            </p>
            <ToggleRow label="Product SKU / Code" checked={config.showSku} onChange={(v) => updateField('showSku', v)} />
            <ToggleRow label="Size / Color Column" checked={config.showVariant} onChange={(v) => updateField('showVariant', v)} />
            <ToggleRow label="Unit Rate Column" checked={config.showUnitPrice} onChange={(v) => updateField('showUnitPrice', v)} />
            <ToggleRow label="Discount Rows" checked={config.showDiscountRows} onChange={(v) => updateField('showDiscountRows', v)} />
            <ToggleRow label="Paid & Due Breakdown" checked={config.showPaidDueRows} onChange={(v) => updateField('showPaidDueRows', v)} />
            <ToggleRow label="Quality / Unit Summary Note" checked={config.showSummaryNote} onChange={(v) => updateField('showSummaryNote', v)} />
            {config.showSummaryNote && (
              <div className="px-2 pt-1 pb-1.5">
                <textarea
                  rows={2}
                  value={config.qualityNoteText}
                  onChange={(e) => updateField('qualityNoteText', e.target.value)}
                  className="w-full px-2.5 py-1.5 bg-neutral-50 border border-neutral-300 rounded-lg text-[11px] focus:outline-none focus:border-black"
                />
              </div>
            )}
          </div>

          {/* 5. Footer Policy & Signature */}
          <div className="space-y-2 pt-3 border-t border-neutral-200">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 px-1">
              Footer Policy &amp; Signature
            </p>
            <ToggleRow label="Exchange Policy Block" checked={config.showExchangePolicy} onChange={(v) => updateField('showExchangePolicy', v)} />
            {config.showExchangePolicy && (
              <div className="px-2 space-y-2">
                <input
                  type="text"
                  value={config.exchangePolicyTitle}
                  onChange={(e) => updateField('exchangePolicyTitle', e.target.value)}
                  placeholder="Policy Title"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 border border-neutral-300 rounded-lg text-[11px] font-semibold focus:outline-none focus:border-black"
                />
                <textarea
                  rows={2}
                  value={config.exchangePolicyText}
                  onChange={(e) => updateField('exchangePolicyText', e.target.value)}
                  placeholder="Policy description"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 border border-neutral-300 rounded-lg text-[11px] focus:outline-none focus:border-black"
                />
              </div>
            )}

            <ToggleRow label="Authorized Signature" checked={config.showSignature} onChange={(v) => updateField('showSignature', v)} />
            {config.showSignature && (
              <div className="px-2">
                <input
                  type="text"
                  value={config.signatureLabel}
                  onChange={(e) => updateField('signatureLabel', e.target.value)}
                  placeholder="Authorized Signature"
                  className="w-full px-2.5 py-1.5 bg-neutral-50 border border-neutral-300 rounded-lg text-[11px] font-semibold focus:outline-none focus:border-black"
                />
              </div>
            )}
          </div>

          {/* 6. Custom Fields (Add / Delete Any Extra Info) */}
          <div className="space-y-3 pt-3 border-t border-neutral-200">
            <p className="text-[10px] font-extrabold uppercase tracking-widest text-neutral-400 px-1">
              Custom Fields (Add / Delete)
            </p>

            {(config.customFields || []).length > 0 && (
              <div className="space-y-1.5">
                {config.customFields.map((field) => (
                  <div
                    key={field.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 bg-neutral-50 border border-neutral-200 rounded-lg"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-neutral-900 truncate">
                        {field.label ? `${field.label}: ` : ''}
                        <span className="font-normal text-neutral-700">{field.value}</span>
                      </p>
                      <span className="text-[10px] uppercase tracking-wider text-neutral-400">
                        Section: {field.placement}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomField(field.id)}
                      title="Delete Field"
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-md cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleAddCustomField} className="space-y-2 bg-neutral-50 p-3 rounded-lg border border-neutral-200">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="Label (e.g. VAT / BIN)"
                  className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded text-[11px] focus:outline-none focus:border-black"
                />
                <input
                  type="text"
                  value={newValue}
                  onChange={(e) => setNewValue(e.target.value)}
                  placeholder="Value (e.g. 00123456)"
                  className="px-2.5 py-1.5 bg-white border border-neutral-300 rounded text-[11px] focus:outline-none focus:border-black"
                />
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={newPlacement}
                  onChange={(e) => setNewPlacement(e.target.value as InvoiceCustomField['placement'])}
                  className="flex-1 px-2.5 py-1.5 bg-white border border-neutral-300 rounded text-[11px] font-semibold cursor-pointer"
                >
                  <option value="meta">Top Order Strip</option>
                  <option value="payment">Payment Summary</option>
                  <option value="footer">Bottom Footer</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-black hover:bg-neutral-800 text-white rounded text-[11px] font-bold uppercase tracking-wider inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Full A4 Paper Demo Preview */}
        <div className="bg-neutral-200/70 border border-neutral-200 rounded-xl p-3 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white px-4 py-2.5 rounded-lg border border-neutral-200">
            <div className="flex items-center gap-2 text-xs font-bold text-neutral-800">
              <Eye className="w-4 h-4 text-neutral-600" />
              <span>Live A4 Demo Preview</span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {(
                [
                  { id: 'cod_advance', label: 'COD + Advance' },
                  { id: 'online_paid', label: 'Online Paid' },
                  { id: 'multi_item', label: 'Multi-Item' },
                ] as { id: DemoPresetKey; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setPreset(item.id)}
                  className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                    preset === item.id
                      ? 'bg-black text-white'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div
              id="demo-printable-invoice"
              className="mx-auto w-full max-w-[210mm] bg-white p-4 sm:px-[14mm] sm:py-[12mm] shadow-md border border-neutral-200"
            >
              <InvoiceSheet order={DEMO_ORDERS[preset]} configOverride={config} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
