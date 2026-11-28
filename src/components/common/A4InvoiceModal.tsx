import React from 'react';
import { X, Printer } from 'lucide-react';
import { Order } from '../../types';
import { printElementById } from '../../lib/printHelper';
import { InvoiceSheet, getFormattedInvoiceNumber } from './InvoiceSheet';

interface A4InvoiceModalProps {
  order: Order;
  isOpen: boolean;
  onClose: () => void;
}

export const A4InvoiceModal: React.FC<A4InvoiceModalProps> = ({ order, isOpen, onClose }) => {
  if (!isOpen) return null;

  const invoiceNumber = getFormattedInvoiceNumber(order.orderNumber, order.id);

  const handlePrint = () => {
    printElementById('printable-customer-invoice', invoiceNumber, 'a4');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-5 bg-black/80 backdrop-blur-xs overflow-y-auto print:p-0 print:bg-white">
      {/* Modal Frame */}
      <div className="bg-neutral-100 rounded-xl sm:rounded-2xl shadow-2xl max-w-[900px] w-full my-2 sm:my-4 max-h-[94vh] flex flex-col overflow-hidden animate-fade-in print:m-0 print:p-0 print:max-w-none print:shadow-none print:rounded-none print:max-h-none print:bg-white">
        {/* Top Control Bar (Hidden in Print) */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 border-b border-neutral-200 flex items-center justify-between gap-2 bg-white shrink-0 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-xs font-bold uppercase tracking-wider text-neutral-900">
              A4 Invoice
            </span>
            <span className="text-xs font-semibold text-neutral-500 truncate">{invoiceNumber}</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              className="px-4 py-2 bg-black hover:bg-neutral-800 text-white rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-2 transition-colors cursor-pointer shadow-xs"
            >
              <Printer className="w-4 h-4" />
              <span>Print / PDF</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close invoice"
              className="p-2 text-neutral-400 hover:text-black rounded-lg hover:bg-neutral-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Fallback window.print stylesheet */}
        <style
          dangerouslySetInnerHTML={{
            __html: `
          @media print {
            body * {
              visibility: hidden !important;
            }
            #printable-customer-invoice, #printable-customer-invoice * {
              visibility: visible !important;
            }
            #printable-customer-invoice {
              position: absolute !important;
              left: 0 !important;
              top: 0 !important;
              width: 100% !important;
              margin: 0 !important;
              padding: 0 !important;
              background: #ffffff !important;
              color: #171717 !important;
              box-shadow: none !important;
              border: none !important;
            }
            @page {
              size: A4 portrait;
              margin: 10mm;
            }
          }
        `,
          }}
        />

        {/* Scrollable A4 Paper Desk */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden p-2.5 sm:p-6 print:p-0 print:overflow-visible">
          <div
            id="printable-customer-invoice"
            className="mx-auto w-full max-w-[210mm] bg-white p-4 sm:px-[14mm] sm:py-[12mm] sm:shadow-sm sm:border sm:border-neutral-200/90 print:max-w-none print:p-0 print:shadow-none print:border-0"
          >
            <InvoiceSheet order={order} />
          </div>
        </div>
      </div>
    </div>
  );
};
