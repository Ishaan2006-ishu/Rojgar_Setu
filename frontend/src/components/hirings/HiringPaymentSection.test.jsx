import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdvanceOrder,
  getHiringPayments,
  verifyAdvancePayment,
} from '../../services/payments.js';
import { HiringPaymentSection } from './HiringPaymentSection.jsx';

vi.mock('../../services/payments.js', () => ({
  createAdvanceOrder: vi.fn(),
  getHiringPayments: vi.fn(),
  verifyAdvancePayment: vi.fn(),
}));

const paymentInfo = {
  hiringId: 'hiring-1',
  finalized: true,
  finalAgreedAmount: 1500,
  advanceAmount: 30000,
  remainingAmount: 120000,
  canPay: true,
  payments: [],
};

const orderResult = {
  payment: { id: 'payment-record-1' },
  keyId: 'rzp_test_public_key',
  order: { id: 'order_test_1', amount: 30000, currency: 'INR' },
};

let checkoutOptions;
let checkout;
let checkoutHandlers;

function installCheckoutMock() {
  checkoutHandlers = {};
  checkout = {
    open: vi.fn(),
    on: vi.fn((event, handler) => {
      checkoutHandlers[event] = handler;
    }),
  };
  window.Razorpay = vi.fn(function razorpayMock(options) {
    checkoutOptions = options;
    return checkout;
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  getHiringPayments.mockResolvedValue(paymentInfo);
  createAdvanceOrder.mockResolvedValue(orderResult);
});

afterEach(() => {
  cleanup();
  delete window.Razorpay;
});

describe('HiringPaymentSection', () => {
  it('shows a retry action when payment information fails to load', async () => {
    getHiringPayments
      .mockRejectedValueOnce({ request: {} })
      .mockResolvedValueOnce(paymentInfo);
    render(
      <HiringPaymentSection
        hiring={{ _id: 'hiring-1', agreementFinalized: true }}
        role="worker"
        token="payment-test-token"
      />,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not reach the server');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('No payments recorded for this hiring.')).toBeInTheDocument();
    expect(getHiringPayments).toHaveBeenCalledTimes(2);
  });

  it('displays the finalized amount, payment history, and opens checkout', async () => {
    installCheckoutMock();
    render(
      <HiringPaymentSection
        hiring={{ _id: 'hiring-1', agreementFinalized: true }}
        role="employer"
        token="payment-test-token"
      />,
    );

    expect(await screen.findByText('₹1,500.00')).toBeInTheDocument();
    expect(screen.getByText('₹300.00')).toBeInTheDocument();
    expect(screen.getByText('No payments recorded for this hiring.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pay Advance' }));

    await waitFor(() => {
      expect(checkout.open).toHaveBeenCalledOnce();
    });
    expect(createAdvanceOrder).toHaveBeenCalledWith('payment-test-token', 'hiring-1');
    expect(window.Razorpay).toHaveBeenCalledWith(expect.objectContaining({
      key: 'rzp_test_public_key',
      order_id: 'order_test_1',
      amount: 30000,
    }));

    const successInfo = {
      ...paymentInfo,
      canPay: false,
      payments: [{
        id: 'payment-record-1',
        amount: 30000,
        currency: 'INR',
        paymentType: 'ADVANCE',
        status: 'SUCCESS',
        paidAt: '2026-03-01T10:00:00.000Z',
      }],
    };
    getHiringPayments.mockResolvedValueOnce(successInfo);
    verifyAdvancePayment.mockResolvedValue({ status: 'SUCCESS' });
    await act(async () => {
      await checkoutOptions.handler({
        razorpay_order_id: 'order_test_1',
        razorpay_payment_id: 'payment_test_1',
        razorpay_signature: 'signed',
      });
    });
    expect(verifyAdvancePayment).toHaveBeenCalledWith('payment-test-token', {
      paymentRecordId: 'payment-record-1',
      razorpay_order_id: 'order_test_1',
      razorpay_payment_id: 'payment_test_1',
      razorpay_signature: 'signed',
    });
    expect(await screen.findByText('Advance payment verified successfully.')).toBeInTheDocument();
    expect(screen.getByText('SUCCESS')).toBeInTheDocument();
  });

  it('shows checkout failures and keeps the payment status visible', async () => {
    installCheckoutMock();
    render(
      <HiringPaymentSection
        hiring={{ _id: 'hiring-1', agreementFinalized: true }}
        role="employer"
        token="payment-test-token"
      />,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Pay Advance' }));

    await waitFor(() => expect(checkout.open).toHaveBeenCalledOnce());
    act(() => {
      checkoutHandlers['payment.failed']({
        error: { description: 'Payment was declined.' },
      });
    });
    expect(await screen.findByRole('alert')).toHaveTextContent('Payment was declined.');
    expect(verifyAdvancePayment).not.toHaveBeenCalled();
  });
});
