import React, { useEffect, useState } from 'react';
import { CheckCircle, Truck, FileText } from 'lucide-react';
import { Order } from '../types';
import { orderService } from '../services/orderService';
import { productService } from '../services/productService';
import { A4InvoiceModal } from '../components/common/A4InvoiceModal';
import { ProgressiveImage } from '../components/common/ProgressiveImage';

interface OrderConfirmationPageProps {
  currentRoute: string;
  onNavigate: (route: string) => void;
}

export const OrderConfirmationPage: React.FC<OrderConfirmationPageProps> = ({
  currentRoute,
  onNavigate,
}) => {
  const url = new URL(window.location.origin + currentRoute);
  const orderId = url.searchParams.get('id');
  const rawNumber = url.searchParams.get('number');
  const hashNumber = url.hash ? url.hash.split('&')[0] : '';
  const orderNumber = rawNumber || hashNumber || null;

  const [order, setOrder] = useState<Order | null>(() =>
    orderId ? orderService.getInstantOrderById(orderId) : null
  );
  const [fallbackImages, setFallbackImages] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    try {
      productService.getLocalProducts().forEach((p) => {
        const img = p.thumbnail || (Array.isArray(p.images) ? p.images[0] : '');
        if (p.id && img) map[p.id] = img;
      });
    } catch {
      // ignore
    }
    return map;
  });
  const [showInvoice, setShowInvoice] = useState(false);

  useEffect(() => {
    if (!orderId) return;
    const instant = orderService.getInstantOrderById(orderId);
    if (instant) setOrder(instant);
    orderService
      .getOrderById(orderId)
      .then((data) => {
        if (data) setOrder(data);
      })
      .catch(() => {});
  }, [orderId]);

  // Ensure every item in the confirmation card has its product thumbnail resolved
  useEffect(() => {
    if (!order?.items?.length) return;
    const missingIds = Array.from(
      new Set(
        order.items
          .filter((it) => !it.productImage && it.productId && !fallbackImages[it.productId])
          .map((it) => it.productId)
      )
    );
    if (missingIds.length === 0) return;

    let active = true;
    Promise.all(
      missingIds.map((pid) =>
        productService
          .getProductById(pid)
          .then((prod) => {
            const img = prod?.thumbnail || (Array.isArray(prod?.images) ? prod.images[0] : '') || '';
            return img ? { pid, img } : null;
          })
          .catch(() => null)
      )
    ).then((resolved) => {
      if (!active) return;
      const updates: Record<string, string> = {};
      resolved.forEach((entry) => {
        if (entry) updates[entry.pid] = entry.img;
      });
      if (Object.keys(updates).length > 0) {
        setFallbackImages((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [order, fallbackImages]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 text-center">
      {/* Success Badge */}
      <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3.5">
        <CheckCircle className="w-8 h-8 sm:w-9 sm:h-9" />
      </div>

      <p className="text-[11px] font-bold uppercase tracking-widest text-emerald-700 mb-1">
        Order Placed Successfully
      </p>
      <h1 className="text-2xl sm:text-4xl font-extrabold text-neutral-900 tracking-tight mb-2">
        Thank You for Your Order!
      </h1>
      <p className="text-xs sm:text-sm text-neutral-500 max-w-md mx-auto mb-7 sm:mb-8">
        We have received your order and our dispatch team is already preparing your package.
      </p>

      {/* Order Details Card */}
      <div className="bg-neutral-50/90 border border-neutral-200 rounded-2xl p-4 sm:p-7 text-left space-y-5 shadow-xs mb-7">
        {/* Card Header with Order Reference & Top-Right Corner Invoice Button */}
        <div className="pb-4 border-b border-neutral-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 block">
                Order Reference
              </span>
              <p className="text-lg sm:text-xl font-extrabold text-black tracking-tight truncate">
                {order?.orderNumber || orderNumber || 'MF-ORDER'}
              </p>
            </div>

            {order && (
              <button
                type="button"
                onClick={() => setShowInvoice(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-neutral-900 text-white text-[11px] font-bold uppercase tracking-wider rounded-lg hover:bg-neutral-800 transition-colors shrink-0 cursor-pointer shadow-2xs"
              >
                <FileText className="w-3.5 h-3.5 text-emerald-400" />
                <span>Invoice</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 text-xs pt-1">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mr-1.5">
                Payment:
              </span>
              <span className="font-bold text-neutral-900 uppercase">
                {order
                  ? (order.paymentMethod || 'cod') === 'cod'
                    ? 'Cash on Delivery (COD)'
                    : `${(order.paymentMethod || 'Online').toUpperCase()} Online Payment`
                  : 'Cash on Delivery (COD)'}
              </span>
            </div>
            {order?.paymentDetails?.transactionId && (
              <p className="text-[11px] text-neutral-600 font-mono">
                TrxID: <span className="font-bold text-black">{order.paymentDetails.transactionId}</span>
              </p>
            )}
          </div>
        </div>

        {order && (
          <>
            {/* Payment Verification Banner (Responsive Mobile & Desktop) */}
            {order.paymentDetails?.transactionId && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-bold leading-snug text-emerald-950">
                    {order.paymentMethod === 'cod'
                      ? `Advance Delivery Charge Paid (৳${Number(order.deliveryCharge) || 0}) via ${order.paymentDetails?.advanceGateway?.toUpperCase() || 'MFS'}`
                      : `Online Payment Submitted via ${(order.paymentMethod || 'Online').toUpperCase()}`}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-emerald-800">
                    <span>
                      Sender:{' '}
                      <span className="font-mono font-semibold">
                        {order.paymentDetails?.senderNumber || order.customerPhone || ''}
                      </span>
                    </span>
                    <span className="text-emerald-400">•</span>
                    <span>
                      TrxID:{' '}
                      <span className="font-mono font-bold text-emerald-950">
                        {order.paymentDetails?.transactionId}
                      </span>
                    </span>
                  </div>
                </div>
                <span className="self-start sm:self-center shrink-0 whitespace-nowrap inline-flex items-center text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 bg-emerald-200/80 text-emerald-900 rounded-md">
                  {order.paymentStatus === 'paid' ? 'Verified' : 'Verification In Progress'}
                </span>
              </div>
            )}

            {/* Items Summary */}
            <div className="space-y-2.5">
              <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 block">
                Ordered Items ({(order.items || []).length})
              </span>
              <div className="bg-white border border-neutral-200/80 rounded-xl divide-y divide-neutral-100 px-3.5 sm:px-4">
                {(order.items || []).map((item, i) => {
                  const resolvedImg =
                    item.productImage?.trim() ||
                    fallbackImages[item.productId] ||
                    '';
                  return (
                    <div key={i} className="py-3 flex items-center justify-between gap-3 text-xs">
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <ProgressiveImage
                          src={resolvedImg}
                          alt={item.productName || 'Item'}
                          wrapperClassName="relative w-14 h-14 sm:w-16 sm:h-16 aspect-square rounded-lg overflow-hidden bg-neutral-100 border border-neutral-200 shrink-0"
                          className="w-full h-full object-cover object-center"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <p className="font-semibold text-neutral-900 leading-snug line-clamp-2">
                            {item.productName || 'Item'}
                          </p>
                          <p className="text-[11px] text-neutral-500">
                            Size: {item.size || 'Std'} • Color: {item.color || 'Default'} • Qty: {item.quantity || 1}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-neutral-900 shrink-0 tabular-nums text-xs sm:text-sm">
                        ৳{(Number(item.totalPrice) || 0).toLocaleString('en-BD')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Address & Delivery Info */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-4 border-t border-neutral-200 text-xs text-neutral-600">
              <div className="space-y-1">
                <span className="font-bold uppercase tracking-wider text-neutral-400 text-[10px] block mb-1">
                  Delivery Destination
                </span>
                <p className="font-semibold text-neutral-900">{order.customerName || 'Customer'}</p>
                {order.shippingAddress?.address && (
                  <p className="leading-relaxed">{order.shippingAddress.address}</p>
                )}
                <p>
                  {[
                    order.shippingAddress?.thana || order.shippingAddress?.upazila,
                    order.shippingAddress?.district,
                    order.shippingAddress?.division,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  {order.shippingAddress?.postCode ? ` - ${order.shippingAddress.postCode}` : ''}
                </p>
                <p className="text-neutral-800 font-medium pt-0.5">{order.customerPhone || ''}</p>
              </div>

              <div className="space-y-1.5">
                <span className="font-bold uppercase tracking-wider text-neutral-400 text-[10px] block mb-1 sm:text-right">
                  Order Breakdown
                </span>
                <div className="flex justify-between gap-4">
                  <span>Subtotal</span>
                  <span className="font-medium text-neutral-900 tabular-nums">
                    ৳{(Number(order.subtotal) || 0).toLocaleString('en-BD')}
                  </span>
                </div>
                {(Number(order.discount) || 0) > 0 && (
                  <div className="flex justify-between gap-4 text-emerald-700">
                    <span>Coupon Discount</span>
                    <span className="font-medium tabular-nums">
                      -৳{(Number(order.discount) || 0).toLocaleString('en-BD')}
                    </span>
                  </div>
                )}
                {(Number(order.onlineDiscount) || 0) > 0 && (
                  <div className="flex justify-between gap-4 text-emerald-700 font-semibold">
                    <span>Online Prepayment Discount</span>
                    <span className="tabular-nums">
                      -৳{(Number(order.onlineDiscount) || 0).toLocaleString('en-BD')}
                    </span>
                  </div>
                )}
                <div className="flex justify-between gap-4">
                  <span>Delivery ({order.deliveryZone || 'Standard'})</span>
                  <span className="font-medium text-neutral-900 tabular-nums">
                    ৳{(Number(order.deliveryCharge) || 0).toLocaleString('en-BD')}
                  </span>
                </div>
                {order.paymentMethod === 'cod' ? (
                  <>
                    <div className="flex justify-between gap-4 text-emerald-700 font-semibold">
                      <span>Advance Delivery Fee</span>
                      <span className="tabular-nums">
                        -৳{(Number(order.deliveryCharge) || 0).toLocaleString('en-BD')}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4 text-sm font-bold text-neutral-900 pt-2 mt-1 border-t border-neutral-200">
                      <span>Due on Delivery</span>
                      <span className="text-black font-extrabold tabular-nums">
                        ৳
                        {(
                          Number(
                            order.dueOnDelivery ??
                              Math.max(0, (Number(order.subtotal) || 0) - (Number(order.discount) || 0))
                          ) || 0
                        ).toLocaleString('en-BD')}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between gap-4 text-sm font-bold text-neutral-900 pt-2 mt-1 border-t border-neutral-200">
                    <span>Total Paid in Full</span>
                    <span className="tabular-nums">
                      ৳{(Number(order.total) || 0).toLocaleString('en-BD')}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        <div className="bg-neutral-100 p-3.5 rounded-xl flex items-start sm:items-center gap-2.5 text-xs text-neutral-700">
          <Truck className="w-4 h-4 text-neutral-800 shrink-0 mt-0.5 sm:mt-0" />
          <span className="leading-relaxed">
            {order?.paymentMethod === 'cod'
              ? 'Our delivery courier team will contact your phone number prior to parcel delivery. Please keep cash ready.'
              : 'Thank you for your online payment. Your package will be dispatched with priority express tracking.'}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            const num = order?.orderNumber || orderNumber || '';
            const id = order?.id || orderId || '';
            const params = new URLSearchParams();
            if (num) params.set('number', num);
            if (id) params.set('id', id);
            onNavigate(`/track-order${params.toString() ? `?${params.toString()}` : ''}`);
          }}
          className="w-full sm:w-auto px-7 py-3 bg-black text-white text-xs font-bold uppercase tracking-wider rounded-xl hover:bg-neutral-800 transition-colors cursor-pointer"
        >
          Track My Order
        </button>
        <button
          onClick={() => onNavigate('/shop')}
          className="w-full sm:w-auto px-7 py-3 border border-neutral-300 text-neutral-700 text-xs font-bold uppercase tracking-wider rounded-xl hover:border-black hover:text-black transition-colors cursor-pointer"
        >
          Continue Shopping
        </button>
      </div>

      {/* A4 Printable Invoice Modal */}
      {order && (
        <A4InvoiceModal
          order={order}
          isOpen={showInvoice}
          onClose={() => setShowInvoice(false)}
        />
      )}
    </div>
  );
};
