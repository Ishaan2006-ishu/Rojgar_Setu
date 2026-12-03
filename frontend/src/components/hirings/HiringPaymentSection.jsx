import { useCallback, useEffect, useRef, useState } from 'react';
import { getApiErrorMessage } from '../../api/auth.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import {
  createAdvanceOrder,
  createFinalPaymentOrder,
  getHiringPayments,
  verifyAdvancePayment,
} from '../../services/payments.js';

const RAZORPAY_CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let checkoutScriptPromise;

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  if (checkoutScriptPromise) return checkoutScriptPromise;

  checkoutScriptPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_URL;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      checkoutScriptPromise = undefined;
      reject(new Error('Could not load Razorpay Checkout. Check your connection and retry.'));
    };
    document.body.appendChild(script);
  });
  return checkoutScriptPromise;
}

function formatCurrency(value) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(value);
}

function formatPaise(value) {
  return formatCurrency(value / 100);
}

function formatDate(value, t) {
  if (!value) return t('hirings.notPaid', 'Not paid yet');
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? t('common.notAvailable', 'Not available')
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function HiringPaymentSection({ hiring, role, token }) {
  const { t } = useLanguage();
  const hiringId = String(hiring?._id ?? hiring?.id ?? '');
  const [paymentInfo, setPaymentInfo] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [isPaying, setIsPaying] = useState(false);
  const [activePaymentType, setActivePaymentType] = useState(null);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const paymentActionInProgressRef = useRef(false);
  const verificationInProgressRef = useRef(false);

  const refreshPayments = useCallback(async () => {
    const result = await getHiringPayments(token, hiringId);
    setPaymentInfo(result);
    setLoadError('');
    return result;
  }, [hiringId, token]);

  useEffect(() => {
    let active = true;
    getHiringPayments(token, hiringId)
      .then((result) => {
        if (active) {
          setPaymentInfo(result);
          setLoadError('');
        }
      })
      .catch((requestError) => {
        if (active) setLoadError(getApiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [hiringId, reloadKey, token]);

  async function verifyCheckoutResponse(paymentRecordId, response, paymentType) {
    if (verificationInProgressRef.current) return;
    verificationInProgressRef.current = true;
    setIsPaying(false);
    setIsVerifying(true);
    setError('');
    setMessage('');
    try {
      const verified = await verifyAdvancePayment(token, {
        paymentRecordId,
        ...response,
      });
      setMessage(
        verified.status === 'SUCCESS'
          ? paymentType === 'FINAL'
            ? t('hirings.finalPaymentVerified', 'Final balance payment verified successfully.')
            : t('hirings.paymentVerified', 'Advance payment verified successfully.')
          : t('hirings.paymentConfirming', 'Payment is being confirmed. Status will update when Razorpay confirms it.'),
      );
      await refreshPayments();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      try {
        await refreshPayments();
      } catch (refreshError) {
        setError(`${getApiErrorMessage(requestError)} ${getApiErrorMessage(refreshError)}`);
      }
    } finally {
      verificationInProgressRef.current = false;
      paymentActionInProgressRef.current = false;
      setActivePaymentType(null);
      setIsVerifying(false);
    }
  }

  async function startPayment(paymentType) {
    if (paymentActionInProgressRef.current || isPaying || isVerifying) return;
    paymentActionInProgressRef.current = true;
    setActivePaymentType(paymentType);
    setIsPaying(true);
    setError('');
    setMessage('');
    try {
      const createOrder = paymentType === 'FINAL'
        ? createFinalPaymentOrder
        : createAdvanceOrder;
      const result = await createOrder(token, hiringId);
      await loadRazorpayCheckout();
      if (!window.Razorpay) {
        throw new Error(t('hirings.checkoutInitError', 'Razorpay Checkout did not initialize. Please retry.'));
      }

      const checkout = new window.Razorpay({
        key: result.keyId,
        amount: result.order.amount,
        currency: result.order.currency,
        name: 'Rojgar Setu',
        description: paymentType === 'FINAL'
          ? t('hirings.hiringFinalPayment', 'Hiring final balance payment')
          : t('hirings.hiringAdvancePayment', 'Hiring advance payment'),
        order_id: result.order.id,
        notes: { paymentRecordId: result.payment.id },
        handler: (response) => verifyCheckoutResponse(
          result.payment.id,
          response,
          paymentType,
        ),
        modal: {
          ondismiss: () => {
            setIsPaying(false);
            setActivePaymentType(null);
            if (!verificationInProgressRef.current) {
              paymentActionInProgressRef.current = false;
            }
          },
        },
        theme: { color: '#176345' },
      });
      checkout.on('payment.failed', (failure) => {
        setError(
          typeof failure?.error?.description === 'string'
            ? failure.error.description
            : t('hirings.paymentFailed', 'Razorpay could not complete the payment.'),
        );
        setIsPaying(false);
        setActivePaymentType(null);
        paymentActionInProgressRef.current = false;
        refreshPayments().catch((requestError) => {
          setError(getApiErrorMessage(requestError));
        });
      });
      checkout.open();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      setIsPaying(false);
      setActivePaymentType(null);
      paymentActionInProgressRef.current = false;
    }
  }

  return (
    <section
      className="mt-4 rounded-xl border border-[#e5ece7] p-4 sm:p-5"
      aria-labelledby="hiring-payment-title"
    >
      <h3 id="hiring-payment-title" className="m-0 text-sm font-bold text-[#244238]">
        {t('hirings.payments', 'Payments')}
      </h3>
      {isLoading ? (
        <p className="mt-3 text-sm text-[#66776f]" role="status">{t('hirings.loadingPaymentInfo', 'Loading payment information…')}</p>
      ) : loadError ? (
        <div className="mt-3 flex flex-wrap items-center gap-3" role="alert">
          <p className="m-0 text-sm text-[#9b3434]">{loadError}</p>
          <button
            type="button"
            className="profile-secondary-button"
            onClick={() => {
              setIsLoading(true);
              setLoadError('');
              setReloadKey((key) => key + 1);
            }}
          >
            {t('common.retry', 'Try again')}
          </button>
        </div>
      ) : (
        <>
          {paymentInfo?.finalized && (
            <>
            <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
                  {t('hirings.finalizedAmount', 'Finalized hiring amount')}
                </dt>
                <dd className="mt-1 text-sm text-[#28443a]">
                  {formatCurrency(paymentInfo.finalAgreedAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
                  {t('hirings.advanceAmount', 'Advance amount')}
                </dt>
                <dd className="mt-1 text-sm text-[#28443a]">
                  {paymentInfo.advanceAmount === null
                    ? t('hirings.notConfigured', 'Not configured')
                    : formatPaise(paymentInfo.advanceAmount)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
                  {t('hirings.remainingBalance', 'Balance due')}
                </dt>
                <dd className="mt-1 text-sm text-[#28443a]">
                  {paymentInfo.remainingBalanceAmount === null
                    ? t('common.notAvailable', 'Not available')
                    : formatPaise(paymentInfo.remainingBalanceAmount)}
                </dd>
              </div>
            </dl>
            <dl className="mt-4 grid grid-cols-1 gap-3 border-t border-[#e5ece7] pt-4 sm:grid-cols-3">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
                  {t('hirings.advancePaymentStatus', 'Advance payment status')}
                </dt>
                <dd className="mt-1 text-sm text-[#28443a]">
                  {t(
                    `hirings.paymentStates.${String(paymentInfo.advancePaymentStatus ?? 'UNPAID').toLowerCase()}`,
                    paymentInfo.advancePaymentStatus ?? 'UNPAID',
                  )}
                  {' · '}
                  {formatPaise(paymentInfo.advancePaidAmount ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
                  {t('hirings.finalPaymentStatus', 'Final balance status')}
                </dt>
                <dd className="mt-1 text-sm text-[#28443a]">
                  {t(
                    `hirings.paymentStates.${String(paymentInfo.finalPaymentStatus ?? 'UNPAID').toLowerCase()}`,
                    paymentInfo.finalPaymentStatus ?? 'UNPAID',
                  )}
                  {' · '}
                  {formatPaise(paymentInfo.finalPaidAmount ?? 0)}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">
                  {t('hirings.overallPaymentStatus', 'Overall payment status')}
                </dt>
                <dd className="mt-1 text-sm text-[#28443a]">
                  {t(
                    `hirings.paymentStates.${String(paymentInfo.paymentStatus ?? 'UNPAID').toLowerCase()}`,
                    paymentInfo.paymentStatus ?? 'UNPAID',
                  )}
                  {' · '}
                  {formatPaise(paymentInfo.totalPaidAmount ?? 0)}
                  {' · '}
                  {paymentInfo.paidPercentage ?? 0}%
                </dd>
              </div>
            </dl>
            </>
          )}

          {role === 'employer' && paymentInfo?.canPay && (
            <button
              type="button"
              className="submit-button mt-4"
              onClick={() => startPayment('ADVANCE')}
              disabled={isPaying || isVerifying}
            >
              {isPaying && activePaymentType === 'ADVANCE'
                ? t('hirings.openingCheckout', 'Opening secure checkout…')
                : t('hirings.payAdvance', 'Pay Advance')}
            </button>
          )}
          {role === 'employer' && paymentInfo?.canPayFinal && (
            <button
              type="button"
              className="submit-button mt-4"
              onClick={() => startPayment('FINAL')}
              disabled={isPaying || isVerifying}
            >
              {isPaying && activePaymentType === 'FINAL'
                ? t('hirings.openingCheckout', 'Opening secure checkout…')
                : t('hirings.payFinalBalance', 'Pay Remaining Amount')}
            </button>
          )}

          {isVerifying && (
            <p className="mt-3 text-sm text-[#66776f]" role="status">
              {t('hirings.verifyingPayment', 'Verifying payment with Razorpay…')}
            </p>
          )}
          {message && <p className="mt-3 text-sm text-[#176345]" role="status">{message}</p>}
          {error && <p className="mt-3 text-sm text-[#9b3434]" role="alert">{error}</p>}

          <div className="mt-5">
            <h4 className="m-0 text-sm font-semibold text-[#28443a]">{t('hirings.paymentHistory', 'Payment history')}</h4>
            {paymentInfo?.payments?.length ? (
              <ul className="mt-2 space-y-2 p-0">
                {paymentInfo.payments.map((payment) => (
                  <li
                    key={payment.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f7faf8] px-3 py-2 text-sm"
                  >
                    <span className="font-medium text-[#28443a]">
                      {t(
                        `hirings.paymentTypes.${String(payment.paymentType ?? '').toLowerCase()}`,
                        payment.paymentType,
                      )} · {formatPaise(payment.amount)}
                    </span>
                    <span className="text-[#52675d]">
                      {t(`status.${String(payment.status ?? '').toLowerCase()}`, payment.status)}
                    </span>
                    <time className="text-xs text-[#71817a]" dateTime={payment.paidAt ?? undefined}>
                      {formatDate(payment.paidAt, t)}
                    </time>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-[#66776f]">{t('hirings.noPayments', 'No payments recorded for this hiring.')}</p>
            )}
          </div>
        </>
      )}
    </section>
  );
}
