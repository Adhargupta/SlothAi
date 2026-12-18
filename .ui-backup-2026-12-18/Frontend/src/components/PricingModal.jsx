import { useContext, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  X,
  Check,
  Loader2,
  ArrowLeft,
  ShieldCheck,
  Zap,
  Sparkle,
  CircleCheck,
  Copy,
  MessageSquare,
} from "lucide-react";
import { api } from "../../utils/axios";
import userContext from "../context/userContext.js";

const RAZORPAY_SRC = "https://checkout.razorpay.com/v1/checkout.js";

// Used only if the payment service can't be reached, so the cards still render.
const FALLBACK_PLANS = [
  { id: "free", name: "Free", amount: 0, credits: 50, validity: 30 },
  { id: "go", name: "Go", amount: 199, credits: 150, validity: 30 },
  { id: "pro", name: "Pro", amount: 299, credits: 300, validity: 30 },
];

const TAGLINES = {
  free: "Try SlothAi at no cost",
  go: "For regular, everyday use",
  pro: "For heavy builders and power users",
};

const POPULAR_PLAN = "pro";

const inr = (n) => `₹${Number(n).toLocaleString("en-IN")}`;

function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_SRC}"]`);
    const script = existing || document.createElement("script");

    script.addEventListener("load", () => resolve(true), { once: true });
    script.addEventListener("error", () => resolve(false), { once: true });

    if (!existing) {
      script.src = RAZORPAY_SRC;
      script.async = true;
      document.body.appendChild(script);
    }
  });
}

function Feature({ children, muted = false }) {
  return (
    <li className="flex items-start gap-2.5 text-[12.5px] leading-5">
      <Check
        size={15}
        className={`mt-[3px] shrink-0 ${muted ? "text-neutral-600" : "text-white"}`}
      />
      <span className={muted ? "text-neutral-500" : "text-neutral-300"}>
        {children}
      </span>
    </li>
  );
}

function PlanCard({ plan, currentPlan, perCredit, bestValue, onSelect }) {
  const isFree = plan.amount === 0;
  const isCurrent = currentPlan === plan.id;
  const popular = plan.id === POPULAR_PLAN;

  let cta = `Get ${plan.name}`;
  if (isFree) cta = isCurrent ? "Your current plan" : "Included";
  else if (isCurrent) cta = "Renew plan";

  const disabled = isFree;

  return (
    <div
      className={`relative flex flex-col rounded-2xl border p-6 transition ${
        popular
          ? "border-white/30 bg-[#17171a] shadow-2xl shadow-black/60"
          : "border-white/[0.09] bg-[#141415] hover:border-white/20"
      }`}
    >
      {popular && (
        <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-black">
          <Sparkle size={10} strokeWidth={2.5} />
          Most popular
        </span>
      )}

      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-white">{plan.name}</h3>
        {isCurrent && (
          <span className="rounded-full border border-white/10 bg-white/[0.08] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-white">
            Current
          </span>
        )}
      </div>

      <p className="mt-1 text-xs text-neutral-500">
        {TAGLINES[plan.id] || "SlothAi credits"}
      </p>

      <div className="mt-6 flex items-baseline gap-1.5">
        <span className="text-4xl font-extrabold tracking-tight text-white">
          {inr(plan.amount)}
        </span>
        <span className="text-xs text-neutral-500">
          {isFree ? "/ forever" : `/ ${plan.validity} days`}
        </span>
      </div>

      <p className="mt-1 h-4 text-[11px] text-neutral-500">
        {isFree ? "No card required" : `₹${perCredit.toFixed(2)} per credit`}
      </p>

      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(plan)}
        className={`mt-6 flex h-11 w-full items-center justify-center rounded-lg text-sm font-semibold transition active:scale-[0.98] ${
          disabled
            ? "cursor-default border border-white/[0.09] bg-white/[0.04] text-neutral-500"
            : popular
              ? "cursor-pointer bg-white text-black shadow-lg shadow-black/30 hover:bg-neutral-200"
              : "cursor-pointer border border-white/15 bg-transparent text-white hover:bg-white/[0.07]"
        }`}
      >
        {cta}
      </button>

      <div className="my-6 h-px bg-white/[0.07]" />

      <ul className="space-y-3">
        <Feature>
          <span className="font-semibold text-white">{plan.credits} credits</span>{" "}
          added to your balance
        </Feature>
        <Feature>Valid for {plan.validity} days</Feature>
        <Feature>Chat, agent and artifact builder</Feature>
        {!isFree && <Feature>Credits stack on top of what you have left</Feature>}
        {bestValue && (
          <Feature>
            <span className="font-semibold text-white">Best value</span> — lowest
            price per credit
          </Feature>
        )}
      </ul>
    </div>
  );
}

function SummaryRow({ label, value, strong = false }) {
  return (
    <div className="flex items-center justify-between py-3 text-sm">
      <span className={strong ? "font-semibold text-white" : "text-neutral-400"}>
        {label}
      </span>
      <span className={strong ? "text-lg font-bold text-white" : "text-neutral-200"}>
        {value}
      </span>
    </div>
  );
}

const dateFmt = (d) =>
  new Date(d).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function ReceiptRow({ label, value, mono = false }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3 text-[13px]">
      <span className="text-neutral-500">{label}</span>
      <span
        className={`truncate text-right text-neutral-200 ${mono ? "font-mono text-[11px]" : ""}`}
      >
        {value}
      </span>
    </div>
  );
}

function SuccessView({ success, onClose, onViewPlans }) {
  const [copied, setCopied] = useState(false);
  const plan = success.planInfo;
  const added = plan?.credits ?? 0;

  const copyPaymentId = async () => {
    try {
      await navigator.clipboard.writeText(success.paymentId || "");
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Couldn't copy. Select the ID and copy it manually.");
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg py-6">
      <div className="flex flex-col items-center text-center">
        <div className="relative flex h-16 w-16 items-center justify-center">
          <span className="absolute inset-0 animate-ping rounded-full bg-white/10 [animation-iteration-count:2]" />
          <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-white/15 bg-white/[0.08]">
            <CircleCheck size={30} className="text-white" />
          </div>
        </div>

        <h2 className="mt-6 text-3xl font-extrabold tracking-tight text-white max-sm:text-2xl">
          Payment successful
        </h2>
        <p className="mt-2 text-sm text-neutral-400">
          Welcome to SlothAi{" "}
          <span className="font-semibold text-white">{plan?.name}</span>.{" "}
          <span className="font-semibold text-white">+{added} credits</span> are ready to use.
        </p>
      </div>

      {/* Balance */}
      <div className="mt-8 grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-white/[0.09] bg-[#141415] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
            Credits left
          </p>
          <p className="mt-2 text-3xl font-extrabold text-white">
            {success.credits ?? "—"}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">+{added} just added</p>
        </div>
        <div className="rounded-xl border border-white/[0.09] bg-[#141415] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-500">
            Valid until
          </p>
          <p className="mt-2 text-xl font-bold text-white">
            {success.planExpiresAt ? dateFmt(success.planExpiresAt) : "—"}
          </p>
          <p className="mt-1 text-[11px] text-neutral-500">
            {plan?.validity} days from today
          </p>
        </div>
      </div>

      {/* Receipt */}
      <div className="mt-3 divide-y divide-white/[0.07] rounded-xl border border-white/[0.09] bg-[#141415] px-4">
        <ReceiptRow label="Plan" value={`SlothAi ${plan?.name}`} />
        <ReceiptRow label="Amount paid" value={inr(plan?.amount ?? 0)} />
        <ReceiptRow label="Paid on" value={dateFmt(success.paidAt)} />
        {success.paymentId && (
          <div className="flex items-center justify-between gap-4 py-3 text-[13px]">
            <span className="text-neutral-500">Payment ID</span>
            <button
              type="button"
              onClick={copyPaymentId}
              title="Copy payment ID"
              className="flex min-w-0 cursor-pointer items-center gap-2 text-neutral-200 transition hover:text-white"
            >
              <span className="truncate font-mono text-[11px]">{success.paymentId}</span>
              {copied ? (
                <Check size={13} className="shrink-0 text-white" />
              ) : (
                <Copy size={13} className="shrink-0 text-neutral-500" />
              )}
            </button>
          </div>
        )}
      </div>

      {/* Actions */}
      <button
        type="button"
        onClick={onClose}
        className="mt-8 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white text-sm font-semibold text-black shadow-lg shadow-black/30 transition hover:bg-neutral-200 active:scale-[0.98]"
      >
        <MessageSquare size={16} />
        Start chatting
      </button>
      <button
        type="button"
        onClick={onViewPlans}
        className="mt-2 flex h-10 w-full cursor-pointer items-center justify-center rounded-lg text-[13px] font-medium text-neutral-400 transition hover:bg-white/[0.05] hover:text-white"
      >
        View plans
      </button>

    </div>
  );
}

export default function PricingModal({ open, onClose }) {
  const { userData, handleUserData } = useContext(userContext);

  const [plans, setPlans] = useState(FALLBACK_PLANS);
  const [loadingPlans, setLoadingPlans] = useState(false);
  const [selected, setSelected] = useState(null);
  const [paying, setPaying] = useState(false);
  const [success, setSuccess] = useState(null);

  const currentPlan = userData?.plan || "free";

  // Fetch the live plans each time the modal opens
  useEffect(() => {
    if (!open) return;

    setSelected(null);
    setSuccess(null);
    setPaying(false);

    let cancelled = false;
    setLoadingPlans(true);

    api
      .get("/payment/payment/plans")
      .then((res) => {
        const list = res.data?.plans;
        if (!cancelled && Array.isArray(list) && list.length) setPlans(list);
      })
      .catch(() => {
        /* keep fallback plans */
      })
      .finally(() => !cancelled && setLoadingPlans(false));

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Close on Escape (unless a payment is in flight)
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !paying) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, paying, onClose]);

  const bestValueId = useMemo(() => {
    const paid = plans.filter((p) => p.amount > 0);
    if (paid.length < 2) return null;
    return paid.reduce((a, b) =>
      a.amount / a.credits <= b.amount / b.credits ? a : b,
    ).id;
  }, [plans]);

  if (!open) return null;

  const startPayment = async () => {
    if (!selected || paying) return;
    setPaying(true);

    try {
      const loaded = await loadRazorpay();
      if (!loaded) {
        toast.error("Couldn't load the payment window. Check your connection.");
        setPaying(false);
        return;
      }

      const { data } = await api.post("/payment/payment/createOrder", {
        plan: selected.id,
      });
      const { order, plan, key } = data;

      const rzp = new window.Razorpay({
        key,
        order_id: order.id,
        amount: order.amount,
        currency: order.currency,
        name: "SlothAi",
        description: `${plan.name} plan · ${plan.credits} credits`,
        prefill: {
          name: userData?.name || "",
          email: userData?.email || "",
        },
        theme: { color: "#111111" },
        modal: {
          ondismiss: () => setPaying(false),
        },
        handler: async (response) => {
          try {
            const verify = await api.post("/payment/payment/verifyPayment", {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            setSuccess({
              ...verify.data,
              planInfo: plan,
              paymentId: response.razorpay_payment_id,
              orderId: response.razorpay_order_id,
              paidAt: new Date(),
            });
            toast.success("Payment successful");
            await handleUserData();
          } catch (error) {
            toast.error(
              error?.response?.data?.message ||
                "Payment received but verification failed. Contact support with your payment ID.",
            );
          } finally {
            setPaying(false);
          }
        },
      });

      rzp.on("payment.failed", (resp) => {
        toast.error(resp?.error?.description || "Payment failed. Try again.");
        setPaying(false);
      });

      rzp.open();
    } catch (error) {
      toast.error(
        error?.response?.data?.message || "Couldn't start the payment. Try again.",
      );
      setPaying(false);
    }
  };

  const handleBackdrop = () => {
    if (!paying) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-start justify-center overflow-y-auto bg-black/80 px-4 py-10 backdrop-blur-sm max-sm:py-4"
      onMouseDown={handleBackdrop}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Upgrade your plan"
        onMouseDown={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl rounded-3xl border border-white/[0.09] bg-[#0f0f10] p-8 shadow-2xl shadow-black/70 max-sm:p-5"
      >
        <button
          type="button"
          title="Close"
          disabled={paying}
          onClick={onClose}
          className="absolute right-5 top-5 cursor-pointer rounded-lg p-2 text-neutral-500 transition hover:bg-white/[0.07] hover:text-white disabled:opacity-40"
        >
          <X size={18} />
        </button>

        {/* ---------- SUCCESS ---------- */}
        {success ? (
          <SuccessView success={success} onClose={onClose} onViewPlans={() => setSuccess(null)} />
        ) : selected ? (
          /* ---------- ORDER SUMMARY ---------- */
          <div className="mx-auto max-w-md py-4">
            <button
              type="button"
              disabled={paying}
              onClick={() => setSelected(null)}
              className="mb-6 flex cursor-pointer items-center gap-2 text-xs text-neutral-400 transition hover:text-white disabled:opacity-40"
            >
              <ArrowLeft size={15} />
              All plans
            </button>

            <h2 className="text-2xl font-extrabold tracking-tight text-white">
              Confirm your upgrade
            </h2>
            <p className="mt-1 text-sm text-neutral-500">
              You'll pay securely with Razorpay — UPI, cards, netbanking and
              wallets.
            </p>

            <div className="mt-6 divide-y divide-white/[0.07] rounded-2xl border border-white/[0.09] bg-[#141415] px-5">
              <SummaryRow label="Plan" value={`SlothAi ${selected.name}`} />
              <SummaryRow label="Credits" value={`+${selected.credits}`} />
              <SummaryRow label="Validity" value={`${selected.validity} days`} />
              <SummaryRow label="Total today" value={inr(selected.amount)} strong />
            </div>

            <button
              type="button"
              disabled={paying}
              onClick={startPayment}
              className="mt-6 flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-white text-sm font-semibold text-black shadow-lg shadow-black/30 transition hover:bg-neutral-200 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70"
            >
              {paying ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  Processing…
                </>
              ) : (
                <>Pay {inr(selected.amount)}</>
              )}
            </button>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-neutral-500">
              <ShieldCheck size={13} />
              Payments are processed by Razorpay. We never see your card details.
            </p>
          </div>
        ) : (
          /* ---------- PLAN CARDS ---------- */
          <>
            <div className="mx-auto max-w-xl text-center">
              <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-white max-sm:text-2xl">
                Upgrade your plan
              </h2>
              <p className="mt-2 text-sm text-neutral-500">
                Pick the credits that fit how you build. One-time purchase, no
                auto-renewal.
              </p>

              {/* {typeof userData?.credits === "number" && (
                <p className="mt-4 inline-flex items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 text-xs text-neutral-400">
                  You have{" "}
                  <span className="font-semibold text-white">
                    {userData.credits} credits
                  </span>{" "}
                  left
                </p>
              )} */}
            </div>

            <div
              className={`mt-12 grid gap-5 transition-opacity md:grid-cols-3 ${
                loadingPlans ? "opacity-60" : "opacity-100"
              }`}
            >
              {plans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  currentPlan={currentPlan}
                  perCredit={plan.amount / plan.credits}
                  bestValue={plan.id === bestValueId}
                  onSelect={setSelected}
                />
              ))}
            </div>

            <p className="mt-8 text-center text-[11px] text-neutral-600">
              Prices in INR. Credits are added instantly after payment.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
