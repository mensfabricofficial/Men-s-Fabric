import React, { useEffect, useState } from 'react';
import { InvoiceConfig, Order, SiteSettings } from '../../types';
import { BrandLogo } from './BrandLogo';
import { Code128Barcode } from './Code128Barcode';
import {
  settingsService,
  defaultSettings,
  mergeInvoiceConfig,
} from '../../services/settingsService';
import { formatDatePart, formatTimePart } from '../../lib/dateFormat';
import {
  getOrderPaidAndDue,
  getOrderCustomerPaidAndDue,
  getOrderRecognizedSale,
  getOrderFreeDeliveryFee,
} from '../../lib/accountingUtils';

interface InvoiceSheetProps {
  order: Order;
  variant?: 'customer' | 'final_sale';
  configOverride?: Partial<InvoiceConfig>;
}

export const getFormattedInvoiceNumber = (orderNumber?: string, fallbackId?: string): string => {
  const raw = (orderNumber || fallbackId || '000000').trim();
  const clean = raw.replace(/^#/, '').trim();
  if (/^INV-/i.test(clean)) return clean.toUpperCase();
  return `INV-${clean}`;
};

export const InvoiceSheet: React.FC<InvoiceSheetProps> = ({
  order,
  variant = 'customer',
  configOverride,
}) => {
  const [settings, setSettings] = useState<SiteSettings>(() => settingsService.getInstantSettings() || defaultSettings);

  useEffect(() => {
    return settingsService.subscribeToSettings(setSettings);
  }, []);

  const cfg: InvoiceConfig = mergeInvoiceConfig(configOverride || settings.invoiceConfig);

  const cleanOrderNum = (order.orderNumber || order.id || '').replace(/^#/, '').trim();
  const displayOrderNumber = cleanOrderNum ? `#${cleanOrderNum}` : '#N/A';
  const invoiceNumber = getFormattedInvoiceNumber(order.orderNumber, order.id);

  const isFinalSale = variant === 'final_sale';
  const isCod = order.paymentMethod === 'cod';
  const deliveryAmt = Math.max(0, Number(order.deliveryCharge) || 0);
  const isFreeDelivery = deliveryAmt === 0 || Boolean(order.freeDeliveryApplied);
  const advancePaid = Boolean(order.advanceDeliveryPaid) && (order.advanceAmount || 0) > 0;

  const customerAmounts = getOrderCustomerPaidAndDue(order);
  const netAmounts = getOrderPaidAndDue(order);
  const resolvedPaidAmount = isFinalSale ? netAmounts.paid : customerAmounts.paid;
  const dueOnDelivery = isFinalSale ? netAmounts.due : customerAmounts.due;

  const rec = order.pipeline?.codReconciliation;
  const freeDelivFee = getOrderFreeDeliveryFee(order);
  const courierCodCharge = Math.max(0, Number(rec?.codCharge ?? order.codCharge ?? 0) || 0);
  const expectedNetProducts = Math.max(
    0,
    (Number(order.subtotal) || 0) - (Number(order.discount) || 0) - (Number(order.onlineDiscount) || 0)
  );
  const computedCustomerCodCharge = Math.max(
    0,
    (Number(order.total) || 0) - (expectedNetProducts + deliveryAmt)
  );
  const customerCodCharge = computedCustomerCodCharge > 0 ? computedCustomerCodCharge : 0;
  const finalSaleTotal =
    rec?.resolved || typeof order.netSaleAmount === 'number'
      ? getOrderRecognizedSale(order)
      : Math.max(0, expectedNetProducts - freeDelivFee - courierCodCharge);

  const totalUnits = (order.items || []).reduce((sum, item) => sum + (item.quantity || 1), 0);

  const formattedDate = formatDatePart(order.createdAt, formatDatePart(new Date()));
  const formattedTime = formatTimePart(order.createdAt, formatTimePart(new Date()));

  const paymentStatusLabel =
    order.paymentStatus === 'paid'
      ? 'Paid'
      : order.paymentStatus === 'refunded'
      ? 'Refunded'
      : order.paymentStatus === 'failed'
      ? 'Failed'
      : isCod && advancePaid
      ? 'Advance Paid'
      : 'Pending';

  const invoiceBadgeLabel = isFinalSale
    ? rec?.resolved
      ? 'Settled'
      : 'Settlement'
    : order.paymentStatus === 'paid' || dueOnDelivery === 0
    ? 'Paid'
    : isCod
    ? 'COD'
    : 'Pending';

  const orderStatusLabel = (order.orderStatus || 'pending').replace(/-/g, ' ');
  const storeAddress = settings.address || 'Dhaka, Bangladesh';
  const storePhone = settings.phone || '+880 1700-000000';
  const storeEmail = settings.email || 'selveelifestyle@gmail.com';

  const shippingRegion = [
    order.shippingAddress?.thana || order.shippingAddress?.upazila,
    order.shippingAddress?.district,
    order.shippingAddress?.division,
  ]
    .filter(Boolean)
    .join(', ');

  const metaCustomFields = (cfg.customFields || []).filter((f) => f.placement === 'meta' && (f.label || f.value));
  const paymentCustomFields = (cfg.customFields || []).filter((f) => f.placement === 'payment' && (f.label || f.value));
  const footerCustomFields = (cfg.customFields || []).filter((f) => f.placement === 'footer' && (f.label || f.value));

  const hasAnyMeta =
    cfg.showOrderRef ||
    cfg.showIssueDate ||
    cfg.showOrderStatus ||
    cfg.showDeliveryZone ||
    metaCustomFields.length > 0;

  return (
    <div
      className="invoice-a4-sheet bg-white text-neutral-900 w-full min-w-0 flex flex-col justify-between text-[12px] sm:text-[13px] leading-relaxed sm:min-h-[268mm] print:min-h-[268mm]"
      style={{
        fontFamily: "'Frank Ruhl Libre', 'Hind Siliguri', Georgia, serif",
        fontVariantNumeric: 'tabular-nums lining-nums',
      }}
    >
      {/* UPPER & MIDDLE CONTENT */}
      <div className="flex-1 flex flex-col">
        {/* 1. Minimal Editorial Header + Barcode */}
        <header className="flex flex-col sm:flex-row sm:items-start justify-between gap-5 pb-6 border-b border-neutral-900">
          <div className="space-y-1.5 min-w-0">
            {cfg.showLogo && <BrandLogo variant="dark" imgClassName="h-8 sm:h-9 w-auto" />}
            {(cfg.showStoreAddress || cfg.showStorePhone || cfg.showStoreEmail) && (
              <div className="pt-1 space-y-0.5 text-[11px] sm:text-xs text-neutral-600">
                {cfg.showStoreAddress && <p>{storeAddress}</p>}
                {(cfg.showStorePhone || cfg.showStoreEmail) && (
                  <p className="break-words">
                    {cfg.showStorePhone && <span>{storePhone}</span>}
                    {cfg.showStorePhone && cfg.showStoreEmail && (
                      <span className="mx-1.5 text-neutral-300">|</span>
                    )}
                    {cfg.showStoreEmail && <span className="break-all">{storeEmail}</span>}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="sm:text-right flex flex-col sm:items-end gap-2 pt-3 sm:pt-0 border-t sm:border-t-0 border-neutral-200 shrink-0">
            <div className="flex items-center gap-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-neutral-500">
                {isFinalSale ? 'Final Sale Invoice' : cfg.invoiceTitle || 'Invoice'}
              </span>
              {cfg.showStatusBadge && (
                <span className="text-[9px] font-semibold uppercase tracking-[0.18em] px-2 py-0.5 border border-neutral-800 text-neutral-900">
                  {invoiceBadgeLabel}
                </span>
              )}
            </div>

            <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-neutral-900 leading-none">
              {invoiceNumber}
            </p>

            {cfg.showBarcode && (
              <div className="w-44 sm:w-48 pt-0.5">
                <Code128Barcode value={invoiceNumber} height={32} showText={false} className="w-full" />
              </div>
            )}
          </div>
        </header>

        {/* 2. Metadata Band */}
        {hasAnyMeta && (
          <section className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-start sm:justify-between gap-y-3 gap-x-6 py-4 border-b border-neutral-200">
            {cfg.showOrderRef && (
              <div className="min-w-0">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
                  Order Ref
                </span>
                <span className="font-semibold text-neutral-900 text-xs sm:text-[13px] break-all">
                  {displayOrderNumber}
                </span>
              </div>
            )}

            {cfg.showIssueDate && (
              <div className="min-w-0">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
                  Issue Date
                </span>
                <span className="font-semibold text-neutral-900 text-xs sm:text-[13px] block">
                  {formattedDate}
                </span>
                {cfg.showIssueTime && (
                  <span className="text-[11px] text-neutral-500 block leading-tight">
                    {formattedTime}
                  </span>
                )}
              </div>
            )}

            {cfg.showOrderStatus && (
              <div className="min-w-0">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
                  Order Status
                </span>
                <span className="font-semibold text-neutral-900 text-xs sm:text-[13px] capitalize">
                  {orderStatusLabel}
                </span>
              </div>
            )}

            {cfg.showDeliveryZone && (
              <div className="min-w-0">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
                  Destination
                </span>
                <span className="font-semibold text-neutral-900 text-xs sm:text-[13px] block truncate">
                  {order.deliveryZone || order.shippingAddress?.district || 'Standard Courier'}
                </span>
              </div>
            )}

            {metaCustomFields.map((field) => (
              <div key={field.id} className="min-w-0">
                <span className="block text-[9px] font-semibold uppercase tracking-[0.2em] text-neutral-400">
                  {field.label || 'Info'}
                </span>
                <span className="font-semibold text-neutral-900 text-xs sm:text-[13px] block break-words">
                  {field.value}
                </span>
              </div>
            ))}
          </section>
        )}

        {/* 3. Recipient & Clean Billing Summary */}
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-10 py-6 border-b border-neutral-200">
          <div className="space-y-1 min-w-0">
            <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-neutral-400 block mb-1.5">
              Billed &amp; Shipped To
            </span>
            <p className="font-bold text-neutral-900 text-base leading-snug break-words">
              {order.customerName || 'Valued Customer'}
            </p>
            {cfg.showCustomerPhone && (
              <p className="text-neutral-800 font-medium text-xs sm:text-[13px]">
                {order.customerPhone}
              </p>
            )}
            {cfg.showCustomerEmail && order.customerEmail && (
              <p className="text-neutral-500 text-xs break-all">{order.customerEmail}</p>
            )}
            {cfg.showShippingAddress && (
              <p className="text-neutral-700 text-xs sm:text-[13px] leading-relaxed pt-1 break-words">
                {order.shippingAddress?.address}
                {shippingRegion
                  ? `, ${shippingRegion}${order.shippingAddress?.postCode ? ` - ${order.shippingAddress.postCode}` : ''}`
                  : ''}
              </p>
            )}
            {cfg.showCustomerNote && order.shippingAddress?.notes && (
              <p className="text-[11px] text-neutral-500 italic pt-1 break-words">
                Note: &ldquo;{order.shippingAddress.notes}&rdquo;
              </p>
            )}
          </div>

          <div className="space-y-2 min-w-0 sm:border-l sm:border-neutral-200 sm:pl-8">
            <span className="text-[9px] font-semibold uppercase tracking-[0.22em] text-neutral-400 block mb-1.5">
              Payment Summary
            </span>

            {cfg.showPaymentMethod && (
              <div className="flex justify-between gap-4 text-xs sm:text-[13px]">
                <span className="text-neutral-500">Payment Method</span>
                <span className="font-semibold text-neutral-900 text-right">
                  {isCod ? 'Cash on Delivery (COD)' : 'Online Prepaid'}
                </span>
              </div>
            )}

            {cfg.showPaymentStatus && (
              <div className="flex justify-between gap-4 text-xs sm:text-[13px]">
                <span className="text-neutral-500">Payment Status</span>
                <span className="font-semibold text-neutral-900 text-right">
                  {paymentStatusLabel}
                </span>
              </div>
            )}

            {cfg.showCurrency && (
              <div className="flex justify-between gap-4 text-xs sm:text-[13px]">
                <span className="text-neutral-500">Currency</span>
                <span className="font-medium text-neutral-800 text-right">BDT (৳)</span>
              </div>
            )}

            {cfg.showSenderNumber && order.paymentDetails?.senderNumber && (
              <div className="flex justify-between gap-4 text-xs sm:text-[13px]">
                <span className="text-neutral-500 shrink-0">Sender Number</span>
                <span className="font-medium text-neutral-800 text-right break-all">
                  {order.paymentDetails.senderNumber}
                </span>
              </div>
            )}

            {cfg.showTransactionId && order.paymentDetails?.transactionId && (
              <div className="flex justify-between gap-4 text-xs sm:text-[13px]">
                <span className="text-neutral-500 shrink-0">Transaction ID</span>
                <span className="font-semibold text-neutral-900 text-right break-all">
                  {order.paymentDetails.transactionId}
                </span>
              </div>
            )}

            {paymentCustomFields.map((field) => (
              <div key={field.id} className="flex justify-between gap-4 text-xs sm:text-[13px]">
                <span className="text-neutral-500 shrink-0">{field.label || 'Note'}</span>
                <span className="font-medium text-neutral-900 text-right break-words">
                  {field.value}
                </span>
              </div>
            ))}

            {isFinalSale ? (
              <>
                {typeof rec?.collectedCash === 'number' && (
                  <div className="flex justify-between gap-4 text-xs sm:text-[13px]">
                    <span className="text-neutral-500">Collected Cash</span>
                    <span className="font-semibold text-neutral-900">
                      ৳{rec.collectedCash.toLocaleString('en-BD')}
                    </span>
                  </div>
                )}
                {freeDelivFee > 0 && (
                  <div className="flex justify-between gap-4 text-xs sm:text-[13px] text-red-700 font-medium">
                    <span>Free Delivery Fee (Seller)</span>
                    <span>-৳{freeDelivFee.toLocaleString('en-BD')}</span>
                  </div>
                )}
                <div className="flex justify-between gap-4 text-xs sm:text-[13px] text-red-700 font-medium">
                  <span>COD Charge</span>
                  <span>
                    {courierCodCharge > 0 ? `-৳${courierCodCharge.toLocaleString('en-BD')}` : '৳0'}
                  </span>
                </div>
                <div className="flex justify-between gap-4 pt-2 border-t border-neutral-200 font-bold text-emerald-800 text-xs sm:text-[13px]">
                  <span>Final Sale Amount</span>
                  <span>৳{finalSaleTotal.toLocaleString('en-BD')}</span>
                </div>
              </>
            ) : (
              cfg.showPaidDueRows && (
                <>
                  {resolvedPaidAmount > 0 && (
                    <div className="flex justify-between gap-4 text-xs sm:text-[13px] text-neutral-800 font-medium">
                      <span>{isCod && advancePaid && dueOnDelivery > 0 ? 'Advance Paid' : 'Paid Amount'}</span>
                      <span>৳{resolvedPaidAmount.toLocaleString('en-BD')}</span>
                    </div>
                  )}
                  {cfg.showDeliveryBenefit && isFreeDelivery && (
                    <div className="flex justify-between gap-4 text-xs sm:text-[13px] text-neutral-700">
                      <span>Delivery</span>
                      <span className="font-medium">Complimentary</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-4 pt-2 border-t border-neutral-200 font-bold text-neutral-900 text-xs sm:text-[13px]">
                    <span>{isCod ? 'Cash Due on Delivery' : 'Balance Due'}</span>
                    <span>৳{dueOnDelivery.toLocaleString('en-BD')}</span>
                  </div>
                </>
              )
            )}
          </div>
        </section>

        {/* 4. Itemized Manifest (Fills middle A4 space gracefully) */}
        <section className="flex-1 py-6">
          {/* Mobile List */}
          <div className="sm:hidden print:hidden">
            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-500 border-b border-neutral-900 pb-2">
              <span>
                Items ({totalUnits} {totalUnits === 1 ? 'pc' : 'pcs'})
              </span>
              <span>Amount</span>
            </div>
            <div className="divide-y divide-neutral-200 border-b border-neutral-300">
              {(order.items || []).map((item, idx) => {
                const itemCode = item.productCode || item.sku;
                return (
                  <div key={idx} className="py-3.5 space-y-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-neutral-900 text-sm leading-snug break-words">
                          <span className="text-xs text-neutral-400 mr-2">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          {item.productName}
                        </p>
                        {(cfg.showVariant || (cfg.showSku && itemCode)) && (
                          <p className="text-xs text-neutral-500 mt-0.5">
                            {cfg.showVariant ? `${item.size} / ${item.color}` : ''}
                            {cfg.showVariant && cfg.showSku && itemCode ? ' • ' : ''}
                            {cfg.showSku && itemCode ? itemCode : ''}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-neutral-900 text-sm whitespace-nowrap shrink-0">
                        ৳{(item.totalPrice || 0).toLocaleString('en-BD')}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-500">
                      {cfg.showUnitPrice
                        ? `${item.quantity} × ৳${(item.unitPrice || 0).toLocaleString('en-BD')}`
                        : `Qty: ${item.quantity}`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop & A4 Print Table */}
          <div className="hidden sm:block print:block">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-y border-neutral-900 text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-600">
                  <th className="py-3 px-2 w-10 text-center">#</th>
                  <th className="py-3 px-2">Description</th>
                  {cfg.showVariant && <th className="py-3 px-2">Variant</th>}
                  <th className="py-3 px-2 text-center w-14">Qty</th>
                  {cfg.showUnitPrice && <th className="py-3 px-2 text-right w-24">Rate</th>}
                  <th className="py-3 px-2 text-right w-28">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 border-b border-neutral-300">
                {(order.items || []).map((item, idx) => {
                  const itemCode = item.productCode || item.sku;
                  return (
                    <tr key={idx}>
                      <td className="py-3.5 px-2 text-center text-xs text-neutral-400 align-top">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-2 text-neutral-900 align-top">
                        <p className="font-semibold text-[13px] text-neutral-900 leading-snug">
                          {item.productName}
                        </p>
                        {cfg.showSku && itemCode && (
                          <span className="text-[11px] text-neutral-500 block mt-0.5">
                            SKU: {itemCode}
                          </span>
                        )}
                      </td>
                      {cfg.showVariant && (
                        <td className="py-3.5 px-2 text-neutral-600 whitespace-nowrap text-xs align-top">
                          {item.size} / {item.color}
                        </td>
                      )}
                      <td className="py-3.5 px-2 text-center font-semibold text-neutral-900 align-top">
                        {item.quantity}
                      </td>
                      {cfg.showUnitPrice && (
                        <td className="py-3.5 px-2 text-right text-neutral-700 whitespace-nowrap align-top">
                          ৳{(item.unitPrice || 0).toLocaleString('en-BD')}
                        </td>
                      )}
                      <td className="py-3.5 px-2 text-right font-bold text-neutral-900 whitespace-nowrap align-top">
                        ৳{(item.totalPrice || 0).toLocaleString('en-BD')}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* LOWER SECTION: TOTALS & ANCHORED A4 FOOTER */}
      <div className="mt-auto pt-4 space-y-8">
        {/* 5. Totals Block */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-2">
          <div className="order-2 sm:order-1 text-xs text-neutral-500 space-y-1 max-w-xs">
            {cfg.showSummaryNote && (
              <>
                <p className="font-semibold text-neutral-800">
                  {(order.items || []).length} Line {(order.items || []).length === 1 ? 'Item' : 'Items'} • {totalUnits} {totalUnits === 1 ? 'Unit' : 'Units'}
                </p>
                {cfg.qualityNoteText && (
                  <p className="leading-relaxed">{cfg.qualityNoteText}</p>
                )}
              </>
            )}
          </div>

          <div className="order-1 sm:order-2 w-full sm:w-76 space-y-2 text-[13px] sm:ml-auto">
            <div className="flex justify-between text-neutral-600">
              <span>Subtotal</span>
              <span>৳{(order.subtotal || 0).toLocaleString('en-BD')}</span>
            </div>

            {cfg.showDiscountRows && (Number(order.discount) || 0) > 0 && (
              <div className="flex justify-between text-neutral-800 font-medium">
                <span>Discount{order.couponCode ? ` (${order.couponCode})` : ''}</span>
                <span>-৳{(Number(order.discount) || 0).toLocaleString('en-BD')}</span>
              </div>
            )}

            {cfg.showDiscountRows && (Number(order.onlineDiscount) || 0) > 0 && (
              <div className="flex justify-between text-neutral-800 font-medium">
                <span>Prepayment Privilege</span>
                <span>-৳{(Number(order.onlineDiscount) || 0).toLocaleString('en-BD')}</span>
              </div>
            )}

            {isFinalSale ? (
              <>
                {deliveryAmt > 0 && (
                  <div className="flex justify-between text-neutral-500">
                    <span>Delivery Charge (Separate)</span>
                    <span>৳{deliveryAmt.toLocaleString('en-BD')}</span>
                  </div>
                )}

                {freeDelivFee > 0 && (
                  <div className="flex justify-between text-red-700 font-medium">
                    <span>Free Delivery Fee (Seller)</span>
                    <span>-৳{freeDelivFee.toLocaleString('en-BD')}</span>
                  </div>
                )}

                <div className="flex justify-between text-red-700 font-medium">
                  <span>COD Charge (Courier Fee)</span>
                  <span>
                    {courierCodCharge > 0 ? `-৳${courierCodCharge.toLocaleString('en-BD')}` : '৳0'}
                  </span>
                </div>

                <div className="flex justify-between text-base font-bold text-emerald-800 pt-2.5 border-t border-neutral-900">
                  <span>Final Sale Amount</span>
                  <span>৳{finalSaleTotal.toLocaleString('en-BD')}</span>
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-between text-neutral-600">
                  <span>Delivery Charge</span>
                  <span>
                    {isFreeDelivery ? 'Complimentary (৳0)' : `৳${deliveryAmt.toLocaleString('en-BD')}`}
                  </span>
                </div>

                {customerCodCharge > 0 && (
                  <div className="flex justify-between text-neutral-600">
                    <span>COD Charge</span>
                    <span>+৳{customerCodCharge.toLocaleString('en-BD')}</span>
                  </div>
                )}

                <div className="flex justify-between text-base font-bold text-neutral-900 pt-2.5 border-t border-neutral-900">
                  <span>Invoice Total</span>
                  <span>৳{(order.total || 0).toLocaleString('en-BD')}</span>
                </div>

                {cfg.showPaidDueRows && resolvedPaidAmount > 0 && (
                  <div className="flex justify-between text-neutral-700 font-medium">
                    <span>{isCod && advancePaid && dueOnDelivery > 0 ? 'Advance Paid' : 'Paid Amount'}</span>
                    <span>-৳{resolvedPaidAmount.toLocaleString('en-BD')}</span>
                  </div>
                )}

                {cfg.showPaidDueRows && (
                  <div className="flex justify-between items-center pt-2 border-t border-dashed border-neutral-300 font-bold text-neutral-900 text-sm">
                    <span>{isCod ? 'Cash Due on Delivery' : 'Balance Due'}</span>
                    <span className="text-base">৳{dueOnDelivery.toLocaleString('en-BD')}</span>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* 6. Anchored Minimal A4 Footer */}
        {(cfg.showExchangePolicy || cfg.showSignature || footerCustomFields.length > 0) && (
          <footer className="pt-5 border-t border-neutral-900 flex flex-col sm:flex-row sm:items-end justify-between gap-6 text-[11px] text-neutral-500">
            <div className="space-y-2 max-w-md">
              {cfg.showExchangePolicy && (
                <div className="space-y-1">
                  {cfg.exchangePolicyTitle && (
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-800">
                      {cfg.exchangePolicyTitle}
                    </p>
                  )}
                  {cfg.exchangePolicyText && (
                    <p className="leading-relaxed">{cfg.exchangePolicyText}</p>
                  )}
                </div>
              )}

              {footerCustomFields.length > 0 && (
                <div className="flex flex-wrap gap-x-5 gap-y-1 pt-1 text-[11px] text-neutral-700">
                  {footerCustomFields.map((field) => (
                    <span key={field.id}>
                      {field.label ? <strong className="font-semibold text-neutral-900">{field.label}: </strong> : null}
                      {field.value}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {cfg.showSignature && (
              <div className="sm:text-right shrink-0">
                <div className="border-b border-neutral-400 w-40 sm:ml-auto mb-1.5" />
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-neutral-700">
                  {cfg.signatureLabel || 'Authorized Signature'}
                </p>
              </div>
            )}
          </footer>
        )}
      </div>
    </div>
  );
};
