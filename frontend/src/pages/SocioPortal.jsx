import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useSocio } from "../context/SocioContext";
import api, { euro, formatApiErrorDetail } from "../lib/api";
import {
  SoccerBall,
  SignOut,
  Star,
  Medal,
  CurrencyEur,
  Receipt,
  PencilSimple,
  Check,
  X,
  DeviceMobile,
  Clock,
  Coins,
  Printer,
  CalendarBlank,
  BookOpen,
  ChatCircle,
  ChatCircleDots,
  Camera,
  Plus,
  Ticket,
  Storefront,
  IdentificationCard,
  Users,
  Crown,
  ChartLine,
  ArrowClockwise,
  ShoppingCart,
  Key,
  LockSimple,
  Bell,
  Lightning,
  Trash,
  CheckCircle,
  Trophy,
  Wallet,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import CommunityChat from "../components/CommunityChat";
import PresenceCalendar from "../components/PresenceCalendar";
import RankingsBoard from "../components/RankingsBoard";
import SocioDigitalCard from "../components/SocioDigitalCard";
import SocioMerch from "../components/SocioMerch";
import SocioFamily from "../components/SocioFamily";
import SocioGifts from "../components/SocioGifts";
import SocioBadges from "../components/SocioBadges";
import SocioRodadaMista from "../components/SocioRodadaMista";
import SocioRaffles from "../components/SocioRaffles";
import SocioParceiros from "../components/SocioParceiros";
import SocioDespesas from "../components/SocioDespesas";
import ClubArchive from "../components/ClubArchive";
import LagartoAmarelo from "../components/LagartoAmarelo";
import { openQuarterlyDoc } from "../lib/quarterlyDoc";
import { openMonthlyDoc } from "../lib/monthlyDoc";
import { printReceipt as printReceiptA6 } from "../lib/receipt";

/** Saudação consoante a hora do dia (Lisboa). */
const timeGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 20) return "Boa tarde";
  return "Boa noite";
};

/** Mensagem do cabeçalho consoante o estado das quotas. */
const QUOTA_GREETING = {
  paid: "🟢 «Parabéns, tudo em dia, quotas regularizadas, és o especial one da ARDN 🏆»",
  pending: "🟡 «Quotas por regularizar – não te esqueças de regularizar as tuas quotas – Não sejas Marcelo 😜»",
  debt: "🔴 «Em dívida – O teu pagamento está em fora de jogo! – regulariza já na App ou na tua associação 😭»",
};

export default function SocioPortal() {
  const { data, logout, refresh } = useSocio();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ contact: "", email: "", morada: "" });
  const [club, setClub] = useState({});
  const [showMb, setShowMb] = useState(false);
  const [mbForm, setMbForm] = useState({ amount: "", mbway_phone: "", note: "", use_points: false, points_to_use: 0, pay_at_counter: false });
  const [showPoints, setShowPoints] = useState(false);
  const [pointsToUse, setPointsToUse] = useState(5);
  const [historyFilter, setHistoryFilter] = useState("today"); // default Hoje
  const [showPointsHist, setShowPointsHist] = useState(false);
  const [pointsHist, setPointsHist] = useState(null);
  const [showQuotas, setShowQuotas] = useState(false);
  const [quotas, setQuotas] = useState({ year: new Date().getFullYear(), quotas: [] });
  const [selectedMonths, setSelectedMonths] = useState([]);
  const [quotaSettings, setQuotaSettings] = useState(null);
  const [payAtCounter, setPayAtCounter] = useState(false);
  const [monthlyValue, setMonthlyValue] = useState("");
  const [honoraryValue, setHonoraryValue] = useState("20");
  const [savingQuotaCfg, setSavingQuotaCfg] = useState(false);
  const [showAccess, setShowAccess] = useState(false);
  const [reqUsePoints, setReqUsePoints] = useState(false);
  // Foto + aniversário
  const [showProfileExtra, setShowProfileExtra] = useState(false);
  const [profileForm, setProfileForm] = useState({ birthday: "", photo_data: "" });
  // Mensagens
  const [showMessages, setShowMessages] = useState(false);
  const [myMessages, setMyMessages] = useState([]);
  const [newMsg, setNewMsg] = useState({ subject: "", message: "" });
  // Chat da comunidade
  const [showCommunity, setShowCommunity] = useState(false);
  // Pedido de consumo
  const [showRequest, setShowRequest] = useState(false);
  const [products, setProducts] = useState([]);
  const [reqCart, setReqCart] = useState({});
  const [reqView, setReqView] = useState("list"); // list | grid
  // Bar aberto/fechado (pedir consumo bloqueado quando fechado)
  const [barOpen, setBarOpen] = useState(null);
  // Alerta de cota em dívida ao fazer pedido
  const [quotaPrompt, setQuotaPrompt] = useState(null); // {list: [{year, month, label, amount}]}
  const [quotaSel, setQuotaSel] = useState([]); // meses de cota selecionados no prompt (numbers)
  // Comprar bilhete (em breve)
  const [showTickets, setShowTickets] = useState(false);
  // Detalhe do que está por pagar
  const [showDebtDetail, setShowDebtDetail] = useState(false);
  // Cartão de Sócio Digital (QR dinâmico)
  const [showCard, setShowCard] = useState(false);
  // Loja de merchandising (indisponível)
  const [showMerch, setShowMerch] = useState(false);
  // Agregado familiar
  const [showFamily, setShowFamily] = useState(false);
  // Financeiro do clube: movimento do mês (todos os sócios) + balanço trimestral (cotas em dia)
  const [monthly, setMonthly] = useState(null);
  const [quarterly, setQuarterly] = useState(null);
  const [monthlyDoc, setMonthlyDoc] = useState(null);
  const [canSeeFinance, setCanSeeFinance] = useState(null);
  // Despesas do trimestre do clube (detalhe ao clicar em Despesas)
  const [showExpenses, setShowExpenses] = useState(false);
  const [expenses, setExpenses] = useState(null);
  const [expensesError, setExpensesError] = useState(null);
  const [myRequests, setMyRequests] = useState([]);
  const [editingReq, setEditingReq] = useState(null);
  const [editItemInfo, setEditItemInfo] = useState({}); // nome/preço de itens do pedido em edição (fallback quando o produto sai da lista)
  const [top5, setTop5] = useState([]);
  const [notif, setNotif] = useState({ unread_messages: 0, community_unseen: 0 });
  const [notifications, setNotifications] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showPin, setShowPin] = useState(false);
  const [pinForm, setPinForm] = useState({ current: "", next: "", confirm: "" });
  // Presenças na sede (calendário + streak) e Tabela de Feitos
  const [presences, setPresences] = useState(null);
  const [showPresences, setShowPresences] = useState(false);
  // 🏆 Historial, Palmarés e Arquivo Documental
  const [showArchive, setShowArchive] = useState(false);
  const [presencePopup, setPresencePopup] = useState(null);
  const [rankings, setRankings] = useState(null);
  const [showRankings, setShowRankings] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);

  const loadMyRequests = async () => {
    try {
      const { data } = await api.get("/socio/consumption-requests");
      setMyRequests(data);
    } catch { /* sem pedidos */ }
  };

  // Notificações do clube (mensagens/respostas do staff) — lidas no servidor, o emissor vê a confirmação
  const loadNotifications = async () => {
    try {
      const { data } = await api.get("/socio/notifications");
      setNotif({ unread_messages: data.unread_messages || 0, community_unseen: data.community_unseen || 0 });
      setNotifications(data.items || []);
    } catch { /* ignore */ }
  };

  const loadPresences = async (month) => {
    try {
      const { data: p } = await api.get("/socio/presences", { params: month ? { month } : {} });
      setPresences(p);
      if (p?.popup) setPresencePopup(p.popup);
    } catch { /* sem presenças registadas */ }
  };

  const openRankings = async () => {
    setShowRankings(true);
    try {
      const { data: r } = await api.get("/socio/rankings");
      setRankings(r);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
      setRankings(null);
    }
  };

  const dismissPresencePopup = async () => {
    setPresencePopup(null);
    api.post("/socio/presences/seen").catch(() => {});
  };

  const setRankingPrivacy = async (value) => {
    setSavingPrivacy(true);
    try {
      await api.put("/socio/privacy", { show_in_rankings: value });
      setRankings((r) => (r ? { ...r, show_in_rankings: value } : r));
      await refresh();
      toast.success(value ? "Passas a aparecer nos rankings do clube" : "Nos rankings apareces como Anónimo");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setSavingPrivacy(false);
    }
  };

  useEffect(() => {
    api.get("/club/info").then((r) => setClub(r.data)).catch(() => {});
    api.get("/socio/bar-status").then((r) => setBarOpen(!!r.data.open)).catch(() => setBarOpen(null));
    // Resumo discreto do mês corrente — todos os sócios (apenas totalizadores)
    api.get("/socio/finance").then((r) => setMonthly(r.data)).catch(() => {});
    // Balanço trimestral e mensal — só devolvem dados se as cotas estiverem em dia (403 caso contrário)
    api.get("/socio/balance-quarterly").then((r) => setQuarterly(r.data)).catch(() => {});
    api.get("/socio/balance-monthly").then((r) => setMonthlyDoc(r.data)).catch(() => {});
    // Cotas em dia? Se não, o sócio não vê saldos do clube — vê aviso
    api.get("/socio/can-see-finance").then((r) => setCanSeeFinance(!!r.data.can_see)).catch(() => setCanSeeFinance(null));
    loadMyRequests();
    loadNotifications();
  }, []);

  // Presenças: carrega ao entrar e atualiza (pop-up em tempo real quando o pedido é servido)
  useEffect(() => {
    if (!data || !data.client) return undefined;
    loadPresences();
    const t = setInterval(loadPresences, 45000);
    return () => clearInterval(t);
  }, [data]);

  useEffect(() => {
    if (data === false) navigate("/socio/login", { replace: true });
  }, [data, navigate]);

  useEffect(() => {
    if (data && data.client) {
      setForm({
        contact: data.client.contact || "",
        email: data.client.email || "",
        morada: data.client.morada || "",
      });
      setMbForm((f) => ({
        ...f,
        amount: String(Math.max(data.client.balance || 0, 0).toFixed(2)),
        mbway_phone: data.client.contact || "",
      }));
      // Pré-carrega resumo das cotas para mostrar X/12 no dashboard
      api.get("/socio/quotas").then(({ data: qd }) => setQuotas(qd)).catch(() => {});
    }
  }, [data]);

  if (!data || !data.client) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-500">
        A carregar...
      </div>
    );
  }

  const { client: c, sales, payments, mbway, family } = data;
  const isMinor = !!(c.is_minor || c.family_head_client_id);
  // Controlo diário de gastos e receitas — área reservada ao sócio 88
  const canUsePersonalLedger = String(c.member_number || "").trim() === "88";
  // Épsilon: resíduos de vírgula flutuante (ex.: 4e-16) não são dívida
  const debt = (c.balance || 0) > 0.004 ? c.balance : 0;

  const MONTHS_PT = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
  const quotaItem = (pid) => {
    const parts = pid.split("-");
    return { label: `Cota ${MONTHS_PT[Number(parts[2]) - 1]}/${parts[1]}`, price: club.quota_monthly_value || 5 };
  };
  const priceOf = (pid) => (pid.startsWith("quota-") ? quotaItem(pid).price : (products.find((x) => x.id === pid)?.price || 0));
  const nameOf = (pid) => (pid.startsWith("quota-") ? quotaItem(pid).label : (products.find((x) => x.id === pid)?.name || ""));
  // Disponível = stock menos o que já está reservado em pedidos pendentes (vem do backend)
  const availOf = (p) => (p.available_quantity != null ? p.available_quantity : p.quantity || 0);

  // Produtos disponíveis ordenados por categoria e ordem alfabética, agrupados
  const availProducts = products
    .filter((p) => !p.is_quota && availOf(p) > 0)
    .sort((a, b) =>
      (a.category || "Outros").localeCompare(b.category || "Outros", "pt") || a.name.localeCompare(b.name, "pt")
    );
  const groups = Object.entries(
    availProducts.reduce((acc, p) => {
      const cat = p.category || "Outros";
      (acc[cat] = acc[cat] || []).push(p);
      return acc;
    }, {})
  ).sort((a, b) => a[0].localeCompare(b[0], "pt"));

  // Vendas ainda em dívida (FIFO igual ao histórico do clube)
  const debtSales = (() => {
    const targeted = new Set();
    let pool = 0;
    payments.forEach((p) => {
      if (p.sale_ids && p.sale_ids.length) p.sale_ids.forEach((sid) => targeted.add(sid));
      else pool += Number(p.total_credited || p.amount || 0);
    });
    const asc = [...sales].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
    const out = [];
    asc.forEach((s) => {
      if (targeted.has(s.id)) return;
      if (pool >= s.total - 1e-9) { pool -= s.total; return; }
      if (pool > 1e-9) { pool = 0; out.push({ ...s, partial: true }); return; }
      out.push(s);
    });
    return out;
  })();

  const onLogout = async () => {
    await logout();
    navigate("/socio/login");
  };

  // Cartão "Total consumido" → leva aos consumos (histórico completo)
  const goToConsumptions = () => {
    setHistoryFilter("all");
    setTimeout(() => {
      document.getElementById("socio-history-card")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 60);
  };

  const onRefresh = async () => {
    try {
      await refresh();
      api.get("/socio/finance").then((r) => setMonthly(r.data)).catch(() => {});
      api.get("/socio/balance-quarterly").then((r) => setQuarterly(r.data)).catch(() => {});
      api.get("/socio/balance-monthly").then((r) => setMonthlyDoc(r.data)).catch(() => {});
      api.get("/socio/can-see-finance").then((r) => setCanSeeFinance(!!r.data.can_see)).catch(() => {});
      loadMyRequests();
      loadNotifications();
      loadPresences();
      toast.success("Dados atualizados");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  // Sino = notificações (avisos do clube), não o formulário de mensagens
  const openNotifications = async () => {
    await loadNotifications();
    setShowNotifications(true);
    // O sócio abriu as notificações → marca como lidas no servidor (o staff vê a confirmação)
    markNotifsRead();
  };

  const reqStatusLabel = { pending: "Pendente", approved: "Aceito · pronto a levantar no balcão", delivered: "Entregue", rejected: "Recusado", cancelled: "Anulado" };
  const reqStatusClass = {
    pending: "bg-amber-500/15 text-amber-300 border-amber-500/30",
    approved: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
    delivered: "bg-sky-500/15 text-sky-300 border-sky-500/30",
    rejected: "bg-rose-500/15 text-rose-300 border-rose-500/30",
    cancelled: "bg-slate-800 text-slate-400 border-slate-700",
  };

  const startEditRequest = async (r) => {
    setEditingReq(r);
    setShowRequest(true);
    // Recarrega a lista de produtos — sem isto o carrinho ficava vazio (produtos não estavam carregados)
    try {
      const { data } = await api.get("/socio/products");
      setProducts(data);
    } catch { /* mantém a lista atual */ }
    const cart = {};
    const info = {};
    (r.items || []).forEach((it) => {
      cart[it.product_id] = (cart[it.product_id] || 0) + Number(it.quantity || 0);
      info[it.product_id] = { name: it.product_name, price: it.unit_price };
    });
    setReqCart(cart);
    setEditItemInfo(info);
  };

  const openExpenses = async () => {
    setShowExpenses(true);
    setExpenses(null);
    setExpensesError(null);
    try {
      const { data } = await api.get("/socio/expenses-quarterly");
      setExpenses(data);
    } catch (e) {
      setExpensesError(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const insistRequest = async (r) => {
    try {
      await api.post(`/socio/consumption-requests/${r.id}/insist`);
      toast.success("Insistência enviada — o staff foi notificado em pop-up");
      await loadMyRequests();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const cancelRequest = async (r) => {
    if (!window.confirm(`Anular este pedido (${euro(r.total)})?`)) return;
    try {
      await api.delete(`/socio/consumption-requests/${r.id}`);
      toast.success("Pedido anulado");
      setEditingReq(null);
      await loadMyRequests();
      await refresh();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const confirmPickup = async (r) => {
    if (!window.confirm(`Confirmas que já levantaste este pedido (${euro(r.total)}) no balcão?`)) return;
    try {
      await api.post(`/socio/consumption-requests/${r.id}/picked-up`);
      toast.success("Pedido marcado como levantado");
      await loadMyRequests();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const submitPinChange = async (e) => {
    e.preventDefault();
    if (pinForm.next !== pinForm.confirm) return toast.error("A confirmação não coincide com o novo PIN");
    try {
      await api.post("/socio/change-pin", { current_pin: pinForm.current, new_pin: pinForm.next });
      toast.success("PIN alterado com sucesso");
      setShowPin(false);
      setPinForm({ current: "", next: "", confirm: "" });
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const saveProfile = async () => {
    try {
      await api.put("/socio/me", {
        contact: form.contact || null,
        email: form.email || null,
        morada: form.morada || null,
      });
      toast.success("Dados atualizados");
      setEditing(false);
      await refresh();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const submitMb = async (e) => {
    e.preventDefault();
    try {
      await api.post("/socio/mbway-request", {
        amount: parseFloat(mbForm.amount),
        mbway_phone: mbForm.pay_at_counter ? "" : mbForm.mbway_phone,
        note: mbForm.note || null,
        use_points: !!mbForm.use_points,
        points_to_use: mbForm.use_points ? Number(mbForm.points_to_use) || 0 : 0,
        pay_at_counter: !!mbForm.pay_at_counter,
      });
      toast.success(mbForm.pay_at_counter ? "Pedido enviado — paga ao balcão quando passares na ARD." : "Pedido enviado — aguarda confirmação do clube.");
      setShowMb(false);
      await refresh();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const submitPoints = async (e) => {
    e.preventDefault();
    try {
      const { data: pay } = await api.post("/socio/pay-with-points", { points: Number(pointsToUse) });
      toast.success(`Pago ${euro(pay.amount)} com ${pay.points_used} pontos`);
      setShowPoints(false);
      await refresh();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const events = [
    ...sales.map((s) => ({ type: "sale", date: s.created_at, ...s })),
    ...payments.map((p) => ({ type: "payment", date: p.created_at, ...p })),
    ...mbway.map((m) => ({ type: "mbway", date: m.created_at, ...m })),
    // Avisos do clube (pedido aceite/recusado, respostas, consumos entre sócios)
    ...notifications.map((n) => ({ type: "notif", date: n.created_at, ...n })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  const inHistoryRange = (iso) => {
    if (historyFilter === "all") return true;
    const d = new Date(iso);
    const now = new Date();
    if (historyFilter === "today") return d.toDateString() === now.toDateString();
    if (historyFilter === "week") {
      const ago = new Date(now); ago.setDate(now.getDate() - 7);
      return d >= ago;
    }
    if (historyFilter === "month") return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    if (historyFilter === "year") return d.getFullYear() === now.getFullYear();
    return true;
  };
  const filteredEvents = events.filter((e) => inHistoryRange(e.date));
  const totalConsumed = filteredEvents.filter((e) => e.type === "sale").reduce((s, e) => s + (e.total || 0), 0);
  const totalPaid = filteredEvents.filter((e) => e.type === "payment").reduce((s, e) => s + (e.amount || 0), 0);

  const loadPointsHist = async () => {
    try {
      const { data } = await api.get("/socio/points-history");
      setPointsHist(data);
      setShowPointsHist(true);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const loadQuotas = async (year) => {
    try {
      const { data } = await api.get("/socio/quotas", { params: year ? { year } : {} });
      setQuotas(data);
      setSelectedMonths([]);
      setPayAtCounter(false);
      try {
        const { data: qs } = await api.get("/socio/quota-settings");
        setQuotaSettings(qs);
        setMonthlyValue(String(qs.monthly_value ?? ""));
        setHonoraryValue(String(qs.honorary_annual_value || 20));
      } catch { /* mantém valores atuais */ }
      setShowQuotas(true);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const saveMonthlyQuota = async () => {
    const value = Number(String(monthlyValue).replace(",", "."));
    if (!value || value < 1) return toast.error("Indica um valor válido para a quota mensal");
    setSavingQuotaCfg(true);
    try {
      const { data } = await api.put("/socio/quota-settings", { monthly_value: value });
      setQuotaSettings(data);
      toast.success(`Quota mensal atualizada para ${euro(value)}`);
      await changeQuotaYear(quotas.year);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setSavingQuotaCfg(false);
    }
  };

  const activateHonorary = async () => {
    const value = Number(String(honoraryValue).replace(",", "."));
    if (!value || value < 20) return toast.error("A quota anual de sócio honorário tem um mínimo de 20 €");
    if (!window.confirm(`Ativar Sócio Honorário 👔 e liquidar os 12 meses de ${quotas.year} com a quota anual de ${euro(value)}?`)) return;
    setSavingQuotaCfg(true);
    try {
      await api.post("/socio/honorary/activate", { annual_value: value });
      toast.success("Sócio Honorário 👔 ativado · 12 meses liquidados");
      setShowQuotas(false);
      await refresh();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    } finally {
      setSavingQuotaCfg(false);
    }
  };

  const changeQuotaYear = async (year) => {
    try {
      const { data } = await api.get("/socio/quotas", { params: { year } });
      setQuotas(data);
      setSelectedMonths([]);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  // Lidas no servidor assim que o sócio as vê (sino ou lista de mensagens)
  const markNotifsRead = () => {
    api.post("/socio/messages/read", {}).catch(() => {});
    setNotif((n) => ({ ...n, unread_messages: 0 }));
    setNotifications((list) => list.map((n) => ({ ...n, read: true })));
  };

  const loadMessages = async () => {
    try {
      const { data } = await api.get("/socio/messages");
      setMyMessages(data);
      setShowMessages(true);
      markNotifsRead();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const sendMessage = async (e) => {
    e.preventDefault();
    if (!newMsg.subject.trim() || !newMsg.message.trim()) return toast.error("Preenche assunto e mensagem");
    try {
      await api.post("/socio/messages", newMsg);
      toast.success("Mensagem enviada à associação");
      setNewMsg({ subject: "", message: "" });
      await loadMessages();
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail));
    }
  };

  const loadRequest = async () => {
    try {
      const { data } = await api.get("/socio/products");
      setProducts(data);
    } catch {
      // Fallback: use full products list if available; else show empty
      try {
        const { data } = await api.get("/products");
        setProducts(data);
      } catch { setProducts([]); }
    }
    setReqCart({});
    setReqUsePoints(false);
    setEditingReq(null);
    // Os 5 itens mais pedidos deste sócio — venda rápida no portal
    try {
      const { data: tp } = await api.get("/socio/top-products", { params: { scope: "mine" } });
      setTop5((tp || []).filter((t) => !String(t.product_name || "").toLowerCase().startsWith("cota")));
    } catch { setTop5([]); }
    // Alerta: cotas por regularizar (mês corrente e anteriores) — pergunta se quer
    // pagar/juntar alguma(s) cota(s) ao pedido, e qual ou quais
    try {
      const y = new Date().getFullYear();
      const m = new Date().getMonth() + 1;
      const { data: qd } = await api.get("/socio/quotas", { params: { year: y } });
      const overdue = (qd.quotas || []).filter((q) => q.month <= m && !(q.status === "paid" && !q.reversed));
      if (overdue.length) {
        setQuotaPrompt({
          list: overdue.map((q) => ({
            year: y,
            month: q.month,
            label: q.label || `Cota ${MONTHS_PT[q.month - 1]}/${y}`,
            amount: q.amount != null ? q.amount : (club.quota_monthly_value || 5),
          })),
        });
        setQuotaSel(overdue.map((q) => q.month)); // por defeito todas selecionadas
        return;
      }
    } catch { /* sem info de cotas — segue o pedido */ }
    setShowRequest(true);
  };

  const openRequestAfterQuota = (selMonths) => {
    // selMonths: array de números de mês a juntar ao pedido como pseudo-produto 'quota-YYYY-MM'
    const next = { ...reqCart };
    (selMonths || []).forEach((mo) => {
      const pid = `quota-${new Date().getFullYear()}-${String(mo).padStart(2, "0")}`;
      next[pid] = 1;
    });
    setReqCart(next);
    setQuotaPrompt(null);
    setShowRequest(true);
  };

  const submitRequest = async () => {
    const items = Object.entries(reqCart).filter(([, q]) => q > 0).map(([product_id, quantity]) => ({ product_id, quantity }));
    if (!items.length) return toast.error("Adiciona pelo menos um item");
    try {
      if (editingReq) {
        await api.put(`/socio/consumption-requests/${editingReq.id}`, { items, use_points: reqUsePoints });
        toast.success("Pedido atualizado · aguarda validação do staff");
      } else {
        await api.post("/socio/consumption-request", { items, use_points: reqUsePoints });
        toast.success("Pedido enviado · aguarda validação do staff");
      }
      setEditingReq(null);
      setReqCart({});
      setReqUsePoints(false);
      setShowRequest(false);
      await loadMyRequests();
      await refresh();
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail));
    }
  };

  const submitProfileExtra = async (e) => {
    e.preventDefault();
    try {
      const body = {};
      if (profileForm.birthday) body.birthday = profileForm.birthday;
      if (profileForm.photo_data) body.photo_data = profileForm.photo_data;
      if (!Object.keys(body).length) return toast.error("Adiciona uma data ou foto");
      const { data } = await api.put("/socio/profile-extra", body);
      if (data.bonus_points) {
        toast.success(`+${data.bonus_points} pontos por completar o perfil!`);
      } else {
        toast.success("Perfil atualizado");
      }
      setShowProfileExtra(false);
      await refresh();
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail));
    }
  };

  const onPhotoSelect = (file) => {
    if (!file) return;
    if (file.size > 1_200_000) return toast.error("Imagem demasiado grande (máx 1 MB)");
    const reader = new FileReader();
    reader.onload = () => setProfileForm((f) => ({ ...f, photo_data: reader.result }));
    reader.readAsDataURL(file);
  };

  const submitQuotas = async () => {
    if (!selectedMonths.length) return toast.error("Seleciona pelo menos um mês");
    try {
      const { data } = await api.post("/socio/quotas/pay", {
        year: quotas.year,
        months: selectedMonths,
        mbway_phone: c.contact || "",
        pay_at_counter: payAtCounter,
      });
      toast.success("Pedido de cotas enviado · aguarda a aprovação da direção");
      setShowQuotas(false);
      await refresh();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const printReceipt = (p) => {
    // Vendas que este pagamento cobriu: usa os sale_ids registados pelo backend;
    // só como fallback (pagamentos antigos sem sale_ids) aplica FIFO sobre vendas anteriores.
    let covered = [];
    if (p.sale_ids && p.sale_ids.length) {
      covered = p.sale_ids
        .map((sid) => sales.find((s) => s.id === sid))
        .filter(Boolean)
        .map((sale) => ({ sale, applied: sale.total }));
    } else {
      const earlierSales = sales.filter((s) => s.created_at <= p.created_at).sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
      let cover = p.total_credited || p.amount;
      for (const s of earlierSales) {
        if (cover <= 0) break;
        const applied = Math.min(cover, s.total);
        cover -= applied;
        covered.push({ sale: s, applied });
      }
    }
    const coveredDocs = covered.map(({ sale, applied }) => ({ ...sale, applied }));
    const res = printReceiptA6(p, {
      client: c,
      quotaStatus: c.quota_status,
      coveredSales: coveredDocs.map((s) => s.tx_number).filter(Boolean),
      coveredSalesDocs: coveredDocs,
      secondCopy: false,
    });
    if (!res.ok) toast.error("Permite popups para imprimir");
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 grain-bg" data-testid="socio-portal-page">
      <header className="border-b border-slate-900 bg-slate-950/80 backdrop-blur-xl sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-green-600 to-green-700 border-2 border-amber-400 flex items-center justify-center">
              <SoccerBall size={22} weight="duotone" className="text-amber-400" />
            </div>
            <div>
              <div className="font-outfit text-lg font-bold tracking-tight leading-tight">
                ARD<span className="text-amber-400">.</span>
              </div>
              <div className="text-[10px] uppercase tracking-[0.2em] text-slate-500 -mt-0.5">
                Portal do sócio
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              data-testid="socio-bell-btn"
              onClick={openNotifications}
              title="Notificações do clube"
              className="relative flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
            >
              <Bell size={16} />
              {(notif.unread_messages + notif.community_unseen) > 0 && (
                <span
                  data-testid="socio-bell-badge"
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center"
                >
                  {notif.unread_messages + notif.community_unseen}
                </span>
              )}
            </button>
            {data?.last_access && (
              <button
                data-testid="socio-last-access"
                onClick={() => setShowAccess(true)}
                title="Ver histórico de acessos"
                className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
              >
                <Clock size={16} />
                <span className="hidden md:inline">Último acesso: {new Date(data.last_access).toLocaleString("pt-PT")}</span>
              </button>
            )}
            <button
              data-testid="socio-refresh-btn"
              onClick={onRefresh}
              title="Atualizar dados"
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
            >
              <ArrowClockwise size={16} /> Atualizar
            </button>
            <button
              data-testid="socio-logout-btn"
              onClick={onLogout}
              className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-slate-400 hover:text-white hover:bg-slate-900 transition-colors"
            >
              <SignOut size={16} /> Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto p-5 md:p-8 space-y-6 animate-in">
        {/* Notificações do clube — pedido aceito/recusado, respostas da direção */}
        {notif.unread_messages > 0 && (
          <button
            onClick={openNotifications}
            data-testid="socio-notifications-banner"
            className="w-full bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-3 flex items-center gap-3 text-left hover:bg-emerald-500/15 transition-colors"
          >
            <Bell size={18} weight="duotone" className="text-emerald-400" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-emerald-300">
                {notif.unread_messages} notificação(ões) do clube — abre para ler e marcar como lidas
              </div>
            </div>
            <span className="text-xs text-emerald-300 font-bold shrink-0">Ver ›</span>
          </button>
        )}

        {/* Hero */}
        <div className="bg-gradient-to-br from-green-600/10 via-slate-900/40 to-amber-500/10 border border-slate-800 rounded-2xl p-6 md:p-8">
          <div className="flex items-start gap-4 flex-wrap">
            {c.photo_data ? (
              <img src={c.photo_data} alt={c.name} data-testid="socio-photo" className="w-16 h-16 rounded-full object-cover border-2 border-amber-400" />
            ) : (
              <div className="w-16 h-16 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-2xl">
                {c.name[0]?.toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-outfit text-3xl sm:text-4xl font-bold tracking-tight" data-testid="socio-name">
                  {timeGreeting()}, {c.name.split(" ")[0]}!
                </h1>
                {(() => {
                  const st = c.quota_status?.status || (c.is_member ? "pending" : "none");
                  const cls = st === "paid"
                    ? "bg-green-500/15 text-green-300 border-green-500/30"
                    : st === "debt"
                    ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                    : "bg-amber-500/15 text-amber-300 border-amber-500/30";
                  const label = st === "paid" ? "Cotas em dia" : st === "debt" ? "Em dívida" : "Por regularizar";
                  const dot = st === "paid" ? "🟢" : st === "debt" ? "🔴" : "🟡";
                  return (
                    <span className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${cls}`} data-testid="socio-quota-badge" title={c.quota_status?.detail || ""}>
                      <Medal size={14} weight={st === "paid" ? "fill" : "regular"} /> {dot} Sócio nº {c.member_number} · {label}
                    </span>
                  );
                })()}
                {c.is_honorary && (
                  <span data-testid="socio-honorary-badge" className="px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-amber-500/25 to-yellow-500/10 text-amber-200 border border-amber-400/50 flex items-center gap-1.5">
                    👔 Sócio Honorário
                  </span>
                )}
              </div>
              {(() => {
                const st = c.quota_status?.status || (c.is_member ? "pending" : "none");
                const msg = QUOTA_GREETING[st];
                if (!msg) return null;
                const tone = st === "paid"
                  ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                  : st === "debt"
                  ? "bg-rose-500/10 border-rose-500/30 text-rose-200"
                  : "bg-amber-500/10 border-amber-500/30 text-amber-200";
                return (
                  <div
                    data-testid="socio-dynamic-greeting"
                    className={`mt-2 rounded-lg border px-3.5 py-2 text-sm font-medium ${tone}`}
                  >
                    {msg}
                  </div>
                );
              })()}
              <div className="flex items-center gap-3 mt-1 flex-wrap">
                <p className="text-sm text-slate-400">
                  Conta corrente do bar · {club.name || "ARD Nespereira"}
                </p>
                {c.is_member && c.quota_status?.detail && (
                  <p
                    data-testid="socio-quota-detail"
                    className={`text-xs font-medium ${c.quota_status.status === "paid" ? "text-emerald-300" : c.quota_status.status === "debt" ? "text-rose-300" : "text-amber-300"}`}
                  >
                    {c.quota_status.detail}
                    {c.quota_status.amount_due > 0 && <span className="text-slate-400"> · a regularizar: {euro(c.quota_status.amount_due)}</span>}
                  </p>
                )}
                {barOpen !== false && (
                  <button
                    data-testid="socio-hero-request-btn"
                    onClick={loadRequest}
                    title="Pedir consumo no bar"
                    className="px-4 py-1.5 rounded-lg text-sm font-bold bg-emerald-500 text-slate-950 hover:bg-emerald-400 shadow-lg shadow-emerald-500/25 flex items-center gap-1.5 transition-all hover:scale-[1.03] active:scale-95"
                  >
                    <Plus size={15} weight="bold" /> Pedir consumo
                  </button>
                )}
              </div>
              {isMinor && family && (
                <div className="flex items-center gap-2 mt-2 flex-wrap" data-testid="socio-minor-badge">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 flex items-center gap-1.5">
                    <Users size={12} weight="duotone" />
                    Menor de idade · Tutela de sócio titular{family.head?.name ? ` · ${family.head.name}` : ""}
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-teal-500/15 text-teal-300 border border-teal-500/30 flex items-center gap-1.5">
                    {family.restriction}
                  </span>
                  {family.consumption_limit ? (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                      Limite do titular: {euro(family.used_this_month)} / {euro(family.consumption_limit)} este mês
                    </span>
                  ) : null}
                </div>
              )}
              {c.direction_role && (
                <div className="flex items-center gap-2 mt-2" data-testid="socio-direction">
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center gap-1.5">
                    <Crown size={12} weight="fill" /> Direção · {c.direction_role}
                  </span>
                </div>
              )}
              {(c.direction_history || []).length > 0 && (
                <div className="text-[11px] text-slate-500 mt-1.5" data-testid="socio-direction-history">
                  Mandatos anteriores: {(c.direction_history || []).map((h) => `${h.role || "—"} ${h.start_year || "?"}–${h.end_year || "presente"}`).join(" · ")}
                </div>
              )}
            </div>
          </div>

          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div
              onClick={() => setShowDebtDetail(true)}
              data-testid="socio-debt-detail-btn"
              title="Ver o que está por pagar"
              className="bg-slate-950/60 border border-amber-500/30 hover:border-amber-500/60 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 flex items-center justify-between">
                <span>A pagar</span>
                <span className="text-amber-300/70 normal-case">Detalhe ›</span>
              </div>
              <div data-testid="socio-debt" className="mt-2 font-outfit text-4xl font-bold text-amber-300">
                {euro(debt)}
              </div>
              {debt > 0 && (
                <>
                  <button
                    data-testid="socio-pay-mbway-btn"
                    onClick={() => { setMbForm((f) => ({ ...f, pay_at_counter: false, use_points: false, points_to_use: 0 })); setShowMb(true); }}
                    className="mt-4 w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-lg flex items-center justify-center gap-2"
                  >
                    <DeviceMobile size={18} weight="bold" /> Pagar por MBWay
                  </button>
                  <button
                    data-testid="socio-pay-counter-btn"
                    onClick={() => { setMbForm((f) => ({ ...f, pay_at_counter: true, use_points: false, points_to_use: 0 })); setShowMb(true); }}
                    className="mt-2 w-full bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold py-2 rounded-lg flex items-center justify-center gap-2 text-sm"
                  >
                    <Storefront size={16} weight="bold" /> Pagar ao balcão
                  </button>
                </>
              )}
            </div>
            <div
              onClick={() => loadPointsHist()}
              data-testid="socio-points-detail-btn"
              title="Ver extrato de pontos"
              className="bg-slate-950/60 border border-green-500/30 hover:border-green-500/60 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-400/80 flex items-center gap-1.5">
                <Star size={11} weight="fill" /> Pontos
                <span className="text-green-300/70 normal-case ml-auto">Extrato ›</span>
              </div>
              <div data-testid="socio-points" className="mt-2 font-outfit text-4xl font-bold text-green-300">
                {c.points || 0}
              </div>
              <div className="text-[10px] text-slate-500 mt-2">
                {c.is_member ? "Acumula 1 pt cada 5€" : "Acumula 1 pt cada 10€"} · troca 5 pts = 1€
              </div>
              {(c.points || 0) >= 5 && debt > 0 && (
                <button
                  data-testid="socio-pay-points-btn"
                  onClick={() => { setPointsToUse(Math.min(Math.floor(c.points / 5) * 5, Math.floor(debt * 5))); setShowPoints(true); }}
                  className="mt-4 w-full bg-green-500/20 hover:bg-green-500/30 border border-green-500/40 text-green-200 font-bold py-2 rounded-lg flex items-center justify-center gap-2 text-sm"
                >
                  <Coins size={16} weight="bold" /> Pagar com pontos
                </button>
              )}
            </div>
            <div
              onClick={goToConsumptions}
              data-testid="socio-total-consumed-btn"
              title="Ver os meus consumos"
              className="bg-slate-950/60 border border-slate-800 hover:border-slate-600 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 flex items-center justify-between">
                <span>Total consumido</span>
                <span className="text-slate-400 normal-case">Consumos ›</span>
              </div>
              <div className="mt-2 font-outfit text-4xl font-bold text-slate-200">
                {euro(c.total_spent || 0)}
              </div>
              <div className="text-[10px] text-slate-500 mt-2">{sales.length} vendas</div>
            </div>
            {c.member_number && quotas && (
              <div
                onClick={() => loadQuotas()}
                title="Consultar quotas pagas e em atraso"
                className="bg-slate-950/60 border border-amber-500/30 hover:border-amber-500/60 rounded-xl p-5 transition-colors cursor-pointer"
                data-testid="socio-quotas-card"
              >
                {(() => {
                  // Contagem sempre sobre os 12 meses do ano (ex.: 10/12)
                  const paid = quotas.quotas.filter((q) => q.status === "paid").length;
                  const total = 12;
                  const pct = Math.round((paid / total) * 100);
                  const upToDate = paid >= total;
                  return (
                    <>
                      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 flex items-center gap-1.5">
                        <CalendarBlank size={11} weight="fill" /> Cotas {quotas.year}
                        <span className="text-amber-300/70 normal-case ml-auto">Ver cotas ›</span>
                      </div>
                      <div className="mt-2 flex items-baseline gap-2">
                        <span data-testid="socio-quotas-paid" className={`font-outfit text-4xl font-bold ${upToDate ? "text-emerald-300" : "text-amber-300"}`}>{paid}</span>
                        <span className="text-slate-500 text-lg">/ {total}</span>
                      </div>
                      <div className="mt-2 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                        <div className={`h-full ${upToDate ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                      </div>
                      <div className="text-[10px] mt-2">
                        {upToDate ? (
                          <span className="text-emerald-300 font-bold" data-testid="socio-quotas-up">✓ Cotas em dia</span>
                        ) : (
                          <span className="text-amber-300">{total - paid} mês(es) por pagar</span>
                        )}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}

            <div
              onClick={() => setShowPresences(true)}
              data-testid="socio-presences-card"
              title="Ver o mapa de presenças na sede e o teu streak"
              className="bg-slate-950/60 border border-amber-500/30 hover:border-amber-500/60 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 flex items-center gap-1.5">
                <CalendarBlank size={11} weight="fill" /> As Minhas Presenças
                <span className="text-amber-300/70 normal-case ml-auto">Calendário ›</span>
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span data-testid="socio-presence-streak" className="font-outfit text-4xl font-bold text-amber-300">
                  {presences?.streak ?? 0}
                </span>
                <span className="text-slate-500 text-sm">dias seguidos</span>
              </div>
              <div className="text-[10px] text-slate-500 mt-2">
                {presences?.next_reward_day
                  ? `Faltam ${presences.days_to_next} dia(s) para +${(presences.rewards || []).find((r) => r.day === presences.next_reward_day)?.points || 0} pts`
                  : "Escalão máximo do streak atingido"}
              </div>
              {presences?.points_blocked && (
                <div className="text-[10px] text-amber-300 mt-1">Pontos do streak bloqueados até regularizares as cotas</div>
              )}
            </div>
            <div
              onClick={openRankings}
              data-testid="socio-rankings-card"
              title="Consultar a Tabela de Feitos (só cotas em dia)"
              className="bg-slate-950/60 border border-slate-800 hover:border-amber-500/60 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 flex items-center gap-1.5">
                <Trophy size={11} weight="duotone" /> Tabela de Feitos
                <span className="text-amber-300/70 normal-case ml-auto">Ver ›</span>
              </div>
              <div className="mt-2 font-outfit text-2xl font-bold text-amber-200">Rankings Top 5</div>
              <div className="text-[10px] text-slate-500 mt-1">
                Residentes da Casa · Mestres da Sede · Hidratados &amp; Acafeinados
              </div>
              {c.ranking_badge ? (
                <div className="text-[10px] text-amber-300 mt-1 truncate" data-testid="socio-ranking-badge">
                  {c.ranking_badge.label} · {c.ranking_badge.month_label}
                </div>
              ) : (
                <div className="text-[10px] text-slate-500 mt-1">{c.quota_status?.status === "paid" ? "Consulta disponível" : "🔒 Exclusivo para cotas em dia"}</div>
              )}
            </div>
            <div
              onClick={() => setShowArchive(true)}
              data-testid="socio-archive-card"
              title="Consultar o historial, o palmarés e o arquivo documental da ARDN"
              className="bg-slate-950/60 border border-amber-500/30 hover:border-amber-500/60 rounded-xl p-5 transition-colors cursor-pointer"
            >
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 flex items-center gap-1.5">
                🏆 Historial e Palmarés
                <span className="text-amber-300/70 normal-case ml-auto">Abrir ›</span>
              </div>
              <div className="mt-2 font-outfit text-2xl font-bold text-amber-200">Memória da ARDN</div>
              <div className="text-[10px] text-slate-500 mt-1">História · palmarés das equipas · arquivo documental</div>
            </div>
            <SocioBadges />
            <SocioRodadaMista />
            <SocioRaffles />
            <SocioParceiros />
          </div>
        </div>

        {/* Movimento do clube — sócio com cotas em dia; caso contrário, aviso em vez de saldos */}
        {canSeeFinance === false ? (
          <div
            className="bg-amber-500/5 border border-amber-500/20 rounded-lg px-4 py-3 text-sm text-amber-300 flex items-center gap-2"
            data-testid="socio-finance-locked"
          >
            <LockSimple size={16} weight="duotone" />
            Consulta a tua associação · cotas por regularizar
          </div>
        ) : monthly && (
          <div
            className="bg-slate-900/30 border border-slate-800/60 rounded-lg px-4 py-2.5 text-[11px] text-slate-500 flex items-center gap-3 flex-wrap"
            data-testid="socio-finance-month"
          >
            <span className="flex items-center gap-1.5 uppercase tracking-[0.15em] text-[10px]">
              <ChartLine size={12} /> Movimento do clube · {new Date().toLocaleDateString("pt-PT", { month: "long", year: "numeric" })}
            </span>
            <span>Receitas <span className="text-slate-300 font-medium">{euro(monthly.income.total)}</span></span>
            <button
              data-testid="socio-expenses-btn"
              onClick={openExpenses}
              title="Ver as despesas do clube neste trimestre"
              className="flex items-center gap-1 text-slate-400 hover:text-amber-300 underline decoration-dotted underline-offset-2"
            >
              Despesas <span className="text-slate-300 font-medium">{euro(monthly.expenses.total)}</span>
              <span className="text-amber-400/80">trimestre ›</span>
            </button>
            <span>Saldo <span className="text-slate-300 font-medium">{euro(monthly.balance)}</span></span>
            {quarterly && (
              <span title="Saldo final financeiro — dinheiro contabilístico em caixa e banco">
                Saldo final financeiro <span className="text-slate-300 font-medium">{euro(quarterly.total_balance ?? 0)}</span>
                {c.direction_role && (
                  <span className="text-slate-600"> (banco {euro(quarterly.bank_balance ?? 0)} + caixa {euro(quarterly.cash_balance ?? 0)})</span>
                )}
              </span>
            )}
            <div className="ml-auto flex items-center gap-3">
              {monthlyDoc && (
                <button
                  data-testid="socio-monthly-pdf-btn"
                  onClick={() => { if (!openMonthlyDoc(monthlyDoc)) toast.error("Permite popups para imprimir o balanço"); }}
                  className="text-amber-400/80 hover:text-amber-300 flex items-center gap-1.5 font-medium"
                  title="Balanço mensal com detalhe de despesas — sócio com cotas em dia"
                >
                  <Printer size={12} /> Balanço mensal ({monthlyDoc.month}) · PDF
                </button>
              )}
              {quarterly && (
                <button
                  data-testid="socio-quarterly-pdf-btn"
                  onClick={() => { if (!openQuarterlyDoc(quarterly)) toast.error("Permite popups para imprimir o balanço"); }}
                  className="text-amber-400/80 hover:text-amber-300 flex items-center gap-1.5 font-medium"
                  title="Balanço trimestral — sócio com cotas em dia"
                >
                  <Printer size={12} /> Balanço trimestral ({quarterly.quarter}) · PDF
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bar fechado — aviso bem visível, pedir consumo bloqueado */}
        {barOpen === false && (
          <div
            data-testid="socio-bar-closed-banner"
            className="bg-rose-500/10 border-2 border-rose-500/40 rounded-2xl p-5 flex items-center gap-4"
          >
            <div className="w-12 h-12 rounded-xl bg-rose-500/20 flex items-center justify-center shrink-0">
              <Storefront size={26} weight="duotone" className="text-rose-400" />
            </div>
            <div>
              <div className="font-outfit text-xl font-bold text-rose-300">Estamos Fechados</div>
              <p className="text-sm text-rose-200/80">Voltamos em breve, fica atento. Enquanto o bar estiver fechado não é possível pedir consumo.</p>
            </div>
          </div>
        )}

        {/* Personal info */}
        <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-outfit text-xl font-semibold">Os meus dados</h3>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                data-testid="socio-pin-btn"
                onClick={() => setShowPin(true)}
                className="px-3 py-1.5 rounded-md text-xs font-medium bg-sky-500/10 text-sky-400 hover:bg-sky-500/20 flex items-center gap-1.5"
              >
                <Key size={14} weight="bold" /> Mudar PIN
              </button>
              {!editing ? (
                <button
                  data-testid="socio-edit-toggle"
                  onClick={() => setEditing(true)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 flex items-center gap-1.5"
                >
                  <PencilSimple size={14} weight="bold" /> Editar
                </button>
              ) : (
                <>
                  <button
                    data-testid="socio-save-btn"
                    onClick={saveProfile}
                    className="px-3 py-1.5 rounded-md text-xs font-bold bg-green-500/15 text-green-300 hover:bg-green-500/25 flex items-center gap-1.5"
                  >
                    <Check size={14} weight="bold" /> Guardar
                  </button>
                  <button
                    data-testid="socio-cancel-btn"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 rounded-md text-xs bg-slate-800 hover:bg-slate-700 flex items-center gap-1.5"
                  >
                    <X size={14} weight="bold" /> Cancelar
                  </button>
                </>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Field label="Telemóvel">
              {editing ? (
                <input
                  data-testid="socio-contact-input"
                  value={form.contact}
                  onChange={(e) => setForm({ ...form, contact: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              ) : (
                <div className="text-slate-200">{c.contact || <span className="text-slate-500">—</span>}</div>
              )}
            </Field>
            <Field label="Email">
              {editing ? (
                <input
                  data-testid="socio-email-input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              ) : (
                <div className="text-slate-200">{c.email || <span className="text-slate-500">—</span>}</div>
              )}
            </Field>
            <Field label="Morada">
              {editing ? (
                <input
                  data-testid="socio-morada-input"
                  value={form.morada}
                  onChange={(e) => setForm({ ...form, morada: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              ) : (
                <div className="text-slate-200">{c.morada || <span className="text-slate-500">—</span>}</div>
              )}
            </Field>
          </div>
          <div className="mt-4 pt-4 border-t border-slate-800 flex items-center gap-2" data-testid="socio-ranking-privacy">
            <input
              id="socio-ranking-privacy-check"
              type="checkbox"
              checked={c.show_in_rankings !== false}
              disabled={savingPrivacy}
              onChange={(e) => setRankingPrivacy(e.target.checked)}
              className="accent-amber-500"
            />
            <label htmlFor="socio-ranking-privacy-check" className="text-xs text-slate-400 cursor-pointer">
              Aparecer nos Rankings do Clube
              <span className="text-slate-500"> — se desativado apareces como Anónimo (Sócio #{c.member_number || "—"})</span>
            </label>
          </div>
        </div>

        {/* MBWay pending */}
        {mbway.filter((m) => m.status === "pending").length > 0 && (
          <div className="bg-amber-500/5 border border-amber-500/20 rounded-xl p-5">
            <div className="flex items-center gap-2 mb-3">
              <Clock size={18} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-lg font-semibold">Pedidos MBWay pendentes</h3>
            </div>
            <ul className="space-y-2">
              {mbway.filter((m) => m.status === "pending").map((m) => (
                <li key={m.id} className="flex items-center justify-between text-sm">
                  <span className="text-slate-400">
                    {new Date(m.created_at).toLocaleString("pt-PT")} · {m.mbway_phone}
                  </span>
                  <span className="font-bold text-amber-300">{euro(m.amount)}</span>
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-500 mt-3">
              Aguardam confirmação por um membro do clube. Saldo só atualiza após validação.
            </p>
          </div>
        )}

        {/* Os meus pedidos de consumo — visíveis, editáveis e anuláveis enquanto pendentes */}
        <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6" data-testid="socio-my-requests">
          <div className="flex items-center gap-2 mb-1 flex-wrap">
            <ShoppingCart size={20} weight="duotone" className="text-emerald-500" />
            <h3 className="font-outfit text-xl font-semibold">Os meus pedidos</h3>
            <span className="text-xs text-slate-500 ml-auto">Edita ou anula enquanto estiver pendente · serás notificado quando for aceito</span>
          </div>
          {myRequests.length === 0 ? (
            <div className="text-sm text-slate-500 py-6 text-center">Ainda não fizeste pedidos de consumo.</div>
          ) : (
            <ul className="space-y-2 mt-3">
              {myRequests.slice(0, 10).map((r) => (
                <li
                  key={r.id}
                  data-testid={`socio-myreq-${r.id}`}
                  className={`flex items-start gap-3 px-4 py-3 rounded-lg border ${
                    r.status === "pending"
                      ? "bg-amber-500/5 border-amber-500/20"
                      : "bg-slate-950/40 border-slate-800"
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-500">
                      {new Date(r.created_at).toLocaleString("pt-PT")}{r.edited_at ? " · editado" : ""}
                    </div>
                    <ul className="text-xs text-slate-400 mt-1 space-y-0.5">
                      {(r.items || []).map((it, j) => (
                        <li key={j}>{it.quantity}× {it.product_name} · {euro(it.subtotal)}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <div className="font-bold text-amber-300">{euro(r.total)}</div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${reqStatusClass[r.status] || ""}`}>
                      {reqStatusLabel[r.status] || r.status}
                    </span>
                    {r.status === "approved" && (
                      <button
                        data-testid={`socio-myreq-pickup-${r.id}`}
                        onClick={() => confirmPickup(r)}
                        className="text-[10px] px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 flex items-center gap-1 font-bold"
                      >
                        <CheckCircle size={11} weight="bold" /> Já levantei
                      </button>
                    )}
                    {r.status === "pending" && (
                      <div className="flex gap-1.5">
                        <button
                          data-testid={`socio-myreq-edit-${r.id}`}
                          onClick={() => startEditRequest(r)}
                          className="text-[10px] px-2 py-1 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 flex items-center gap-1"
                        >
                          <PencilSimple size={11} weight="bold" /> Editar
                        </button>
                        <button
                          data-testid={`socio-myreq-insist-${r.id}`}
                          onClick={() => insistRequest(r)}
                          disabled={Date.now() - new Date(r.created_at).getTime() < 5 * 60 * 1000}
                          title="Insistir: avisa o staff em pop-up que ainda estás à espera (disponível 5 min após o pedido)"
                          className="text-[10px] px-2 py-1 rounded bg-sky-500/10 text-sky-300 border border-sky-500/30 hover:bg-sky-500/20 disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                        >
                          <Lightning size={11} weight="fill" /> Insistir{r.insist_count ? ` (${r.insist_count})` : ""}
                        </button>
                        <button
                          data-testid={`socio-myreq-cancel-${r.id}`}
                          onClick={() => cancelRequest(r)}
                          className="text-[10px] px-2 py-1 rounded bg-rose-500/10 text-rose-300 border border-rose-500/30 hover:bg-rose-500/20 flex items-center gap-1"
                        >
                          <Trash size={11} /> Anular
                        </button>
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* History */}
        <div id="socio-history-card" className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Receipt size={20} weight="duotone" className="text-amber-500" />
              <h3 className="font-outfit text-xl font-semibold">Histórico</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {barOpen === false ? (
                <span
                  data-testid="socio-bar-closed"
                  title="O bar está fechado"
                  className="text-xs px-3 py-1.5 rounded-md bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1.5 font-bold"
                >
                  <Storefront size={13} weight="duotone" /> Estamos Fechados · Volta em breve, fica atento
                </span>
              ) : (
                <button
                  data-testid="socio-request-btn"
                  onClick={loadRequest}
                  className="text-xs px-3 py-1.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25 flex items-center gap-1.5"
                >
                  <Plus size={13} weight="bold" /> Pedir consumo
                </button>
              )}
              <button
                data-testid="socio-messages-btn"
                onClick={loadMessages}
                className="text-xs px-3 py-1.5 rounded-md bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 hover:bg-fuchsia-500/25 flex items-center gap-1.5"
              >
                <ChatCircle size={13} weight="duotone" /> Mensagens
              </button>
              <button
                data-testid="socio-card-btn"
                onClick={() => setShowCard(true)}
                className="text-xs px-3 py-1.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 flex items-center gap-1.5"
              >
                <IdentificationCard size={13} weight="duotone" /> Cartão de Sócio
              </button>
              <button
                data-testid="socio-merch-btn"
                onClick={() => setShowMerch(true)}
                className="text-xs px-3 py-1.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 flex items-center gap-1.5"
              >
                <Storefront size={13} weight="duotone" /> Loja
              </button>
              {!isMinor && (
                <button
                  data-testid="socio-family-btn"
                  onClick={() => setShowFamily(true)}
                  className="text-xs px-3 py-1.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 hover:bg-teal-500/25 flex items-center gap-1.5"
                >
                  <Users size={13} weight="duotone" /> Agregado familiar
                </button>
              )}
              <button
                data-testid="socio-community-btn"
                onClick={() => setShowCommunity(true)}
                className="text-xs px-3 py-1.5 rounded-md bg-teal-500/15 text-teal-300 border border-teal-500/30 hover:bg-teal-500/25 flex items-center gap-1.5"
              >
                <ChatCircleDots size={13} weight="duotone" /> Comunidade
              </button>
              <button
                data-testid="socio-profile-extra-btn"
                onClick={() => setShowProfileExtra(true)}
                disabled={!!(c.birthday && c.photo_data)}
                title={c.birthday && c.photo_data ? "Já tens foto e data definidas. Pede ao administrador para alterar." : ""}
                className="text-xs px-3 py-1.5 rounded-md bg-pink-500/15 text-pink-300 border border-pink-500/30 hover:bg-pink-500/25 flex items-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Camera size={13} weight="duotone" /> {c.birthday && c.photo_data ? "Perfil completo" : "Foto + Aniversário"}
              </button>
              {!isMinor && (
                <button
                  data-testid="socio-quotas-btn"
                  onClick={() => loadQuotas()}
                  className="text-xs px-3 py-1.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 flex items-center gap-1.5"
                >
                  <CalendarBlank size={13} weight="duotone" /> Pagar cotas
                </button>
              )}
              <button
                data-testid="socio-points-hist-btn"
                onClick={loadPointsHist}
                className="text-xs px-3 py-1.5 rounded-md bg-green-500/15 text-green-300 border border-green-500/30 hover:bg-green-500/25 flex items-center gap-1.5"
              >
                <Star size={13} weight="duotone" /> Extrato de pontos
              </button>
              <button
                data-testid="socio-tickets-btn"
                onClick={() => setShowTickets(true)}
                className="text-xs px-3 py-1.5 rounded-md bg-violet-500/15 text-violet-300 border border-violet-500/30 hover:bg-violet-500/25 flex items-center gap-1.5"
              >
                <Ticket size={13} weight="duotone" /> Comprar bilhete
              </button>
              {canUsePersonalLedger && (
                <button
                  data-testid="socio-expenses-tab-btn"
                  onClick={() => document.getElementById("socio-expenses-card")?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="text-xs px-3 py-1.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25 flex items-center gap-1.5"
                >
                  <Wallet size={13} weight="duotone" /> Gastos
                </button>
              )}
              <a
                href="/manual.html"
                target="_blank"
                rel="noreferrer"
                data-testid="socio-manual-link"
                className="text-xs px-3 py-1.5 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30 hover:bg-sky-500/25 flex items-center gap-1.5"
              >
                <BookOpen size={13} weight="duotone" /> Manual
              </a>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/60 p-1 flex-wrap" data-testid="socio-history-filter">
              {[
                { v: "today", l: "Hoje" },
                { v: "week", l: "Semana" },
                { v: "month", l: "Mês" },
                { v: "year", l: "Ano" },
                { v: "all", l: "Sempre" },
              ].map((opt) => (
                <button
                  key={opt.v}
                  data-testid={`socio-filter-${opt.v}`}
                  onClick={() => setHistoryFilter(opt.v)}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-bold uppercase tracking-wider transition-colors ${
                    historyFilter === opt.v ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"
                  }`}
                >{opt.l}</button>
              ))}
            </div>
            <div className="flex gap-3 text-xs">
              <span className="text-slate-500">Consumido: <strong className="text-rose-300">{euro(totalConsumed)}</strong></span>
              <span className="text-slate-500">Pago: <strong className="text-emerald-300">{euro(totalPaid)}</strong></span>
            </div>
          </div>
          {filteredEvents.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">Sem atividade no período.</div>
          ) : (
            <ul className="space-y-2" data-testid="socio-history">
              {filteredEvents.map((ev, i) => (
                <li
                  key={i}
                  data-testid={ev.type === "payment" ? `socio-payment-${ev.id}` : ev.type === "sale" ? `socio-sale-${ev.id}` : ev.type === "notif" ? `socio-notif-hist-${ev.id}` : `socio-mbway-${ev.id}`}
                  className={`flex items-start gap-3 px-4 py-3 rounded-lg border ${
                    ev.type === "sale"
                      ? "bg-rose-500/5 border-rose-500/10"
                      : ev.type === "payment"
                      ? "bg-emerald-500/5 border-emerald-500/10"
                      : ev.status === "pending"
                      ? "bg-amber-500/5 border-amber-500/15"
                      : ev.status === "confirmed"
                      ? "bg-emerald-500/5 border-emerald-500/10"
                      : "bg-slate-800/30 border-slate-700"
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-500">
                      {new Date(ev.date).toLocaleString("pt-PT")}
                    </div>
                    <div className="text-sm font-medium text-slate-200 mt-0.5">
                      {ev.type === "sale" && "Consumo"}
                      {ev.type === "payment" && "Pagamento"}
                      {ev.type === "mbway" && `MBWay · ${ev.status === "pending" ? "pendente" : ev.status === "confirmed" ? "confirmado" : "rejeitado"}`}
                      {ev.type === "notif" && ev.subject}
                    </div>
                    {ev.type === "notif" && (
                      <p className="text-xs text-slate-400 mt-1 whitespace-pre-wrap">{ev.message}</p>
                    )}
                    {ev.type === "sale" && (
                      <ul className="text-xs text-slate-400 mt-1.5 space-y-0.5">
                        {ev.items.map((it, j) => (
                          <li key={j}>{it.quantity}× {it.product_name} · {euro(it.subtotal)}</li>
                        ))}
                        {ev.points_earned > 0 && (
                          <li className="text-green-300">+{ev.points_earned} pts</li>
                        )}
                      </ul>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    {ev.type === "notif" ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold border bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
                        Aviso
                      </span>
                    ) : (
                      <div
                        className={`font-bold ${
                          ev.type === "sale"
                            ? "text-rose-400"
                            : ev.type === "payment"
                            ? "text-emerald-400"
                            : "text-amber-300"
                        }`}
                      >
                        {ev.type === "sale" ? "+" : "-"}{euro(ev.type === "sale" ? ev.total : ev.amount)}
                      </div>
                    )}
                    {ev.type === "payment" && (
                      <button
                        data-testid={`socio-print-receipt-${ev.id}`}
                        onClick={() => printReceipt(ev)}
                        title="Ver / imprimir recibo"
                        className="text-[10px] text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
                      >
                        <Printer size={11} weight="duotone" /> Recibo
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Consumos entre sócios: deixar pago / delegar pagamento (abaixo do histórico) */}
        <SocioGifts me={c} onNotify={loadNotifications} />

        {/* Controlo diário de gastos e receitas — área reservada ao sócio 88 (último bloco) */}
        {canUsePersonalLedger && <SocioDespesas />}
      </main>

      {showPoints && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowPoints(false)}
          data-testid="points-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              <Coins size={22} weight="duotone" className="text-green-400" />
              <h3 className="font-outfit text-xl font-semibold">Pagar com pontos</h3>
            </div>
            <p className="text-sm text-slate-400 mb-5">
              Cada <strong className="text-green-300">5 pontos = 1 €</strong>. Desconta diretamente no saldo a pagar.
            </p>
            <form onSubmit={submitPoints} className="space-y-4">
              <div className="bg-slate-950 border border-green-500/20 rounded-lg p-4">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
                  <span>Pontos disponíveis</span>
                  <span className="text-green-300 font-bold">{c.points || 0}</span>
                </div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Em dívida</span>
                  <span className="text-amber-300 font-bold">{euro(debt)}</span>
                </div>
              </div>
              <Field label="Pontos a usar (múltiplos de 5)">
                <input
                  data-testid="points-input"
                  type="number"
                  min="5"
                  step="5"
                  max={Math.min(c.points || 0, Math.floor(debt * 5))}
                  required
                  value={pointsToUse}
                  onChange={(e) => setPointsToUse(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-green-500/50"
                />
              </Field>
              <div className="bg-slate-950 border border-amber-500/20 rounded-lg p-4 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-[0.2em] text-amber-400/80">Vais pagar</span>
                <span className="font-outfit text-3xl font-bold text-amber-300">
                  {euro((Number(pointsToUse) || 0) / 5)}
                </span>
              </div>
              <div className="flex gap-2 pt-2">
                <button type="button" onClick={() => setShowPoints(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Cancelar</button>
                <button data-testid="points-submit-btn" type="submit" className="flex-1 px-4 py-2.5 rounded-lg bg-green-500 hover:bg-green-400 text-slate-950 font-bold">
                  Confirmar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showPointsHist && pointsHist && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowPointsHist(false)}
          data-testid="socio-points-hist-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 max-h-[85vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <Star size={22} weight="fill" className="text-green-400" />
              <h3 className="font-outfit text-xl font-semibold">Extrato de pontos</h3>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-4">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-center">
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Ganhos</div>
                <div className="font-outfit text-xl font-bold text-green-300">+{pointsHist.earned}</div>
              </div>
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-center">
                <div className="text-[10px] text-slate-500 uppercase tracking-wider">Gastos</div>
                <div className="font-outfit text-xl font-bold text-rose-300">−{pointsHist.spent}</div>
              </div>
              <div className="bg-slate-950 border border-amber-500/30 rounded-lg p-3 text-center">
                <div className="text-[10px] text-amber-400/80 uppercase tracking-wider">Saldo</div>
                <div className="font-outfit text-xl font-bold text-amber-300">{c.points || 0}</div>
              </div>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1 pr-1">
              {pointsHist.items.length === 0 ? (
                <div className="text-center text-slate-500 py-8 text-sm">Sem movimentos.</div>
              ) : pointsHist.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between text-sm px-3 py-2 rounded bg-slate-950/50 border border-slate-800/50">
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] text-slate-500">{new Date(it.created_at).toLocaleString("pt-PT")}</div>
                    <div className="text-xs text-slate-300 truncate">{it.note}</div>
                  </div>
                  <span className={`font-bold ${it.delta > 0 ? "text-green-300" : "text-rose-300"}`}>
                    {it.delta > 0 ? "+" : ""}{it.delta} pts
                  </span>
                </div>
              ))}
            </div>
            <button onClick={() => setShowPointsHist(false)} className="mt-4 w-full px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Fechar</button>
          </div>
        </div>
      )}

      {showProfileExtra && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowProfileExtra(false)} data-testid="socio-profile-extra-modal">
          <form onSubmit={submitProfileExtra} onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Camera size={22} weight="duotone" className="text-pink-400" />
              <h3 className="font-outfit text-xl font-semibold">Perfil + Bónus 2 pts</h3>
            </div>
            <p className="text-xs text-slate-400">Adiciona a tua foto e data de nascimento. Quando ambos estiverem preenchidos pela primeira vez ganhas <strong>+2 pontos</strong>. <span className="text-amber-300">Após guardar, só o administrador pode alterar.</span></p>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Data de nascimento</label>
              <input
                data-testid="socio-bday-input"
                type="date"
                value={profileForm.birthday || c.birthday || ""}
                onChange={(e) => setProfileForm({ ...profileForm, birthday: e.target.value })}
                disabled={!!c.birthday}
                className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white disabled:opacity-60 disabled:cursor-not-allowed"
              />
              {c.birthday && <p className="text-[10px] text-amber-400 mt-1">Já definida — pede ao admin para alterar.</p>}
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Foto (jpg/png, máx 1 MB)</label>
              <input
                data-testid="socio-photo-input"
                type="file"
                accept="image/*"
                onChange={(e) => onPhotoSelect(e.target.files?.[0])}
                disabled={!!c.photo_data}
                className="mt-1 w-full text-xs text-slate-300 disabled:opacity-60 disabled:cursor-not-allowed"
              />
              {(profileForm.photo_data || c.photo_data) && (
                <img src={profileForm.photo_data || c.photo_data} alt="foto" className="mt-2 w-24 h-24 rounded-full object-cover border-2 border-amber-400" />
              )}
              {c.photo_data && <p className="text-[10px] text-amber-400 mt-1">Já definida — pede ao admin para alterar.</p>}
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowProfileExtra(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700">Cancelar</button>
              <button data-testid="socio-profile-extra-submit" type="submit" className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {showNotifications && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowNotifications(false)}
          data-testid="socio-notifications-modal"
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <Bell size={22} weight="duotone" className="text-emerald-400" />
              <h3 className="font-outfit text-xl font-semibold">Notificações</h3>
              <span className="text-xs text-slate-500 ml-auto">{notifications.length}</span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1" data-testid="socio-notifications-list">
              {notifications.length === 0 ? (
                <div className="text-center text-slate-500 py-8 text-sm">Sem notificações.</div>
              ) : notifications.map((n) => (
                <div
                  key={n.id}
                  data-testid={`socio-notif-${n.id}`}
                  className={`rounded-lg px-3 py-2 border ${n.read ? "bg-slate-950/50 border-slate-800" : "bg-emerald-500/5 border-emerald-500/25"}`}
                >
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>{new Date(n.created_at).toLocaleString("pt-PT")}</span>
                    {!n.read && <span className="text-emerald-400 font-bold">nova</span>}
                  </div>
                  <div className="font-semibold text-slate-200 text-sm mt-0.5">{n.subject}</div>
                  <p className="text-xs text-slate-400 whitespace-pre-wrap">{n.message}</p>
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-4">
              <button
                onClick={() => { setShowNotifications(false); loadMessages(); }}
                className="flex-1 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm flex items-center justify-center gap-1.5"
              >
                <ChatCircle size={14} weight="duotone" /> Ver mensagens
              </button>
              <button onClick={() => setShowNotifications(false)} className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm">Fechar</button>
            </div>
          </div>
        </div>
      )}

      {showMessages && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowMessages(false)} data-testid="socio-messages-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[90vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <ChatCircle size={22} weight="duotone" className="text-fuchsia-400" />
              <h3 className="font-outfit text-xl font-semibold">Mensagens</h3>
            </div>
            <form onSubmit={sendMessage} className="space-y-2 mb-4 bg-slate-950/60 border border-slate-800 rounded-lg p-3">
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80">Enviar mensagem à associação</div>
              <input
                data-testid="socio-new-subject"
                value={newMsg.subject}
                onChange={(e) => setNewMsg({ ...newMsg, subject: e.target.value })}
                placeholder="Assunto"
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white text-sm"
              />
              <textarea
                data-testid="socio-new-message"
                value={newMsg.message}
                onChange={(e) => setNewMsg({ ...newMsg, message: e.target.value })}
                rows={3}
                placeholder="Mensagem..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white text-sm"
              />
              <button data-testid="socio-send-message" type="submit" className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg py-2 text-sm">Enviar</button>
            </form>
            <div className="flex-1 overflow-y-auto space-y-2">
              {myMessages.length === 0 ? (
                <div className="text-center text-slate-500 py-6 text-sm">Sem mensagens.</div>
              ) : myMessages.map((m) => (
                <div key={m.id} data-testid={`socio-msg-${m.id}`} className={`rounded-lg px-3 py-2 border ${m.from_staff ? "bg-fuchsia-500/5 border-fuchsia-500/20" : "bg-slate-950/50 border-slate-800"}`}>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span>{m.from_staff ? "Da associação" : "Tua mensagem"} · {new Date(m.created_at).toLocaleString("pt-PT")}</span>
                    {m.reply && <span className="text-emerald-400">✓ respondida</span>}
                  </div>
                  <div className="font-semibold text-slate-200 text-sm mt-0.5">{m.subject}</div>
                  <p className="text-xs text-slate-400 whitespace-pre-wrap">{m.message}</p>
                  {m.reply && (
                    <div className="mt-2 bg-emerald-500/5 border-l-2 border-emerald-500/40 pl-2 py-1">
                      <div className="text-[10px] uppercase tracking-wider text-emerald-400/80 font-bold">Resposta</div>
                      <p className="text-xs text-slate-300 whitespace-pre-wrap">{m.reply}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
            <button onClick={() => setShowMessages(false)} className="mt-3 w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700">Fechar</button>
          </div>
        </div>
      )}

      {showCommunity && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowCommunity(false)} data-testid="socio-community-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[90vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <ChatCircleDots size={22} weight="duotone" className="text-teal-400" />
              <h3 className="font-outfit text-xl font-semibold">Chat da comunidade</h3>
            </div>
            <CommunityChat me={c} />
            <button onClick={() => setShowCommunity(false)} className="mt-3 w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700">Fechar</button>
          </div>
        </div>
      )}

      {showRequest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => { setShowRequest(false); setEditingReq(null); setEditItemInfo({}); }} data-testid="socio-request-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl p-6 max-h-[95vh] flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <Plus size={22} weight="bold" className="text-emerald-400" />
              <h3 className="font-outfit text-xl font-semibold">{editingReq ? "Editar pedido" : "Pedir consumo"}</h3>
            </div>
            <p className="text-xs text-slate-400 mb-3">O pedido vai para o staff validar. Quando aprovado, é lançado na tua conta.</p>
            {isMinor && (
              <div className="mb-3 rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs text-sky-200 font-semibold flex items-center gap-2" data-testid="req-minor-hint">
                <Users size={14} weight="duotone" className="shrink-0" />
                <span>{family?.restriction || "Menor tutelado: só podes pedir bebidas não alcoólicas, comida, snacks e gomas/doces."}
                  {family?.consumption_limit ? <> Limite do titular: {euro(family.used_this_month)} / {euro(family.consumption_limit)} este mês.</> : null}</span>
              </div>
            )}

            {/* Os 5 itens mais pedidos deste sócio — venda rápida */}
            {top5.length > 0 && !editingReq && (
              <div className="mb-3" data-testid="req-top5">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold mb-1 px-1">Os teus 5 mais pedidos</div>
                <div className="flex flex-wrap gap-2">
                  {top5.map((t) => {
                    const p = products.find((x) => x.name === t.product_name && !x.is_quota && availOf(x) > 0);
                    if (!p) return null;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        data-testid={`req-top-${p.id}`}
                        onClick={() => setReqCart({ ...reqCart, [p.id]: (reqCart[p.id] || 0) + 1 })}
                        className="px-2.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 hover:bg-emerald-500/20 text-xs flex items-center gap-1.5"
                      >
                        <Lightning size={11} weight="fill" className="text-emerald-400" />
                        <span className="font-medium text-slate-200">{p.name}</span>
                        <span className="text-amber-400 font-bold">{euro(p.price)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Carrinho actual (com +/- e remover) */}
            {Object.entries(reqCart).filter(([, q]) => q > 0).length > 0 && (
              <div className="mb-3 bg-slate-950 border border-amber-500/30 rounded-lg p-2 max-h-[48vh] min-h-[120px] shrink-0 overflow-y-auto" data-testid="req-cart-list">
                <div className="text-[10px] uppercase tracking-wider text-amber-400 font-bold mb-1.5 px-1">
                  No carrinho · {Object.entries(reqCart).filter(([, q]) => q > 0).length} artigo(s) · podes ajustar aqui
                </div>
                {Object.entries(reqCart).filter(([, q]) => q > 0).map(([pid, q]) => {
                  const isQuota = pid.startsWith("quota-");
                  const p = products.find((x) => x.id === pid);
                  const info = editItemInfo[pid];
                  const pname = isQuota ? nameOf(pid) : (p ? p.name : (info?.name || nameOf(pid) || "Produto"));
                  const price = isQuota ? priceOf(pid) : (p ? p.price : (info?.price ?? priceOf(pid)));
                  return (
                    <div key={pid} className="flex items-center justify-between gap-2 py-1.5 px-1 border-b border-slate-800 last:border-0">
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium break-words">{pname}</div>
                        <div className="text-[10px] text-slate-500">{euro(price)} · subtotal {euro(price * q)}{!isQuota && !p && <span className="text-amber-500"> · indisponível agora</span>}</div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          data-testid={`req-dec-${pid}`}
                          onClick={() => {
                            const next = { ...reqCart };
                            const nq = (next[pid] || 0) - 1;
                            if (nq <= 0) delete next[pid]; else next[pid] = nq;
                            setReqCart(next);
                          }}
                          className="w-7 h-7 rounded bg-slate-800 hover:bg-slate-700 text-base font-bold"
                          title="Retirar 1"
                        >−</button>
                        <span className="min-w-[24px] text-center font-bold text-amber-300 text-sm">{q}</span>
                        <button
                          type="button"
                          data-testid={`req-inc-${pid}`}
                          onClick={() => setReqCart({ ...reqCart, [pid]: q + 1 })}
                          disabled={!isQuota && (!p || q >= availOf(p))}
                          className="w-7 h-7 rounded bg-slate-800 hover:bg-slate-700 text-base font-bold disabled:opacity-30"
                          title={!isQuota && !p ? "Produto indisponível" : !isQuota && q >= availOf(p) ? "Quantidade disponível esgotada" : "Adicionar 1"}
                        >+</button>
                        <button
                          type="button"
                          data-testid={`req-rm-${pid}`}
                          onClick={() => {
                            const next = { ...reqCart };
                            delete next[pid];
                            setReqCart(next);
                          }}
                          className="w-7 h-7 rounded bg-rose-950 hover:bg-rose-900 text-rose-400 text-xs ml-1"
                          title="Remover"
                        >×</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between mb-1 px-1">
              <div className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Produtos disponíveis</div>
              <div className="inline-flex rounded-md border border-slate-800 bg-slate-900/60 p-0.5" data-testid="req-view-toggle">
                {[
                  { v: "list", l: "Lista" },
                  { v: "grid", l: "Grelha" },
                ].map((o) => (
                  <button
                    key={o.v}
                    type="button"
                    data-testid={`req-view-${o.v}`}
                    onClick={() => setReqView(o.v)}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${reqView === o.v ? "bg-slate-700 text-white" : "text-slate-400 hover:text-white"}`}
                  >{o.l}</button>
                ))}
              </div>
            </div>
            <div className="flex-1 min-h-[110px] overflow-y-auto mb-3 pr-1" data-testid="req-products">
              {groups.map(([cat, arr]) => (
                <div key={cat} className="mb-2">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-400/80 bg-slate-950/60 rounded px-2 py-1 mb-1">{cat}</div>
                  {reqView === "list" ? (
                    <div className="divide-y divide-slate-800/60 border border-slate-800 rounded-lg overflow-hidden">
                      {arr.map((p) => (
                        <button
                          type="button"
                          key={p.id}
                          data-testid={`req-prod-${p.id}`}
                          disabled={!!reqCart[p.id] && reqCart[p.id] >= availOf(p)}
                          onClick={() => setReqCart({ ...reqCart, [p.id]: (reqCart[p.id] || 0) + 1 })}
                          className="w-full text-left px-3 py-2 bg-slate-950 hover:bg-slate-900 flex items-center justify-between gap-2 text-xs disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="truncate font-medium">{p.name}</div>
                            {reqCart[p.id] && <div className="text-emerald-400 text-[10px]">× {reqCart[p.id]} no carrinho</div>}
                          </div>
                          <div className="text-right shrink-0">
                            <div className="text-amber-400 font-bold">{euro(p.price)}</div>
                            <div className="text-[10px] text-slate-500">{availOf(p)} disp.</div>
                          </div>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {arr.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          data-testid={`req-prod-${p.id}`}
                          disabled={!!reqCart[p.id] && reqCart[p.id] >= availOf(p)}
                          onClick={() => setReqCart({ ...reqCart, [p.id]: (reqCart[p.id] || 0) + 1 })}
                          className="text-left px-2 py-2 rounded bg-slate-950 border border-slate-800 hover:border-amber-500/40 text-xs disabled:opacity-30 disabled:cursor-not-allowed"
                        >
                          <div className="truncate font-medium">{p.name}</div>
                          <div className="text-amber-400 font-bold text-[11px]">{euro(p.price)}</div>
                          <div className="text-[10px] text-slate-500">{availOf(p)} disp.</div>
                          {reqCart[p.id] && <div className="text-emerald-400 text-[10px] mt-0.5">× {reqCart[p.id]} no carrinho</div>}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <label className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-green-500/40 mb-3">
              <input
                data-testid="req-use-points"
                type="checkbox"
                checked={reqUsePoints}
                onChange={(e) => setReqUsePoints(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-green-500"
              />
              <span className="text-xs text-slate-200">
                <strong>Descontar pontos no pagamento</strong>
                {c.points ? <span className="text-slate-500"> · tens {c.points} pts</span> : null}
                <span className="block text-[10px] text-slate-500 font-normal">O staff é informado e abate os pontos à dívida quando pagares.</span>
              </span>
            </label>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 mb-3 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-slate-500 font-bold">Total</span>
              <span data-testid="req-total" className="font-outfit text-xl font-bold text-amber-300">
                {euro(Object.entries(reqCart).reduce((s, [pid, q]) => {
                  const fallback = editItemInfo[pid]?.price;
                  return s + (pid.startsWith("quota-") ? priceOf(pid) : (products.find((x) => x.id === pid)?.price ?? fallback ?? 0)) * q;
                }, 0))}
              </span>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => { setShowRequest(false); setEditingReq(null); setEditItemInfo({}); }} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700">Cancelar</button>
              <button data-testid="req-submit" onClick={submitRequest} disabled={!Object.keys(reqCart).length} className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold">{editingReq ? "Guardar alterações" : "Enviar pedido"}</button>
            </div>
          </div>
        </div>
      )}

      {/* Despesas do trimestre do clube */}
      {showExpenses && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowExpenses(false)}
          data-testid="socio-expenses-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 mb-1">
              <ChartLine size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold flex-1">
                Despesas do clube · {expenses?.quarter || "trimestre"}
              </h3>
              <button onClick={() => setShowExpenses(false)} className="p-1.5 rounded bg-slate-800 hover:bg-slate-700" data-testid="socio-expenses-close">
                <X size={14} weight="bold" />
              </button>
            </div>
            {expenses ? (
              <>
                <div className="flex items-center justify-between bg-rose-500/5 border border-rose-500/20 rounded-lg px-4 py-3 my-3">
                  <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-rose-300/80">Total de despesas</span>
                  <span className="font-outfit text-2xl font-bold text-rose-300">{euro(expenses.total)}</span>
                </div>
                <div className="text-[11px] text-slate-500 mb-3">
                  {expenses.period?.from} → {expenses.period?.to} · {expenses.count} despesa(s)
                </div>
                {expenses.items.length === 0 ? (
                  <div className="text-sm text-slate-500 text-center py-8">Sem despesas registadas neste trimestre.</div>
                ) : (
                  <ul className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
                    {expenses.items.map((it, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs border-b border-slate-800/60 pb-1.5">
                        <span className="text-slate-500 w-16 shrink-0">{it.date ? new Date(it.date).toLocaleDateString("pt-PT") : "—"}</span>
                        <span className="flex-1 min-w-0">
                          <span className="text-slate-200">{it.description}</span>
                          <span className="block text-[10px] text-slate-500">{it.kind} · {it.supplier}</span>
                        </span>
                        <strong className="text-rose-300 shrink-0">{euro(it.amount)}</strong>
                      </li>
                    ))}
                  </ul>
                )}
              </>
            ) : expensesError ? (
              <div className="text-sm text-rose-300 py-6 text-center">{expensesError}</div>
            ) : (
              <div className="text-sm text-slate-500 py-8 text-center">A carregar despesas...</div>
            )}
          </div>
        </div>
      )}

      {showQuotas && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowQuotas(false)}
          data-testid="socio-quotas-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <CalendarBlank size={22} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold">Cotas</h3>
              <select
                data-testid="socio-quotas-year"
                value={quotas.year}
                onChange={(e) => changeQuotaYear(Number(e.target.value))}
                className="ml-auto bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-sm"
              >
                {[0, -1, -2].map((delta) => {
                  const y = new Date().getFullYear() + delta;
                  return <option key={y} value={y}>{y}</option>;
                })}
              </select>
            </div>
            <p className="text-xs text-slate-400 mb-4">
              Seleciona os meses em aberto que pretendes pagar. O pedido só é lançado depois de aprovado pela direção.
            </p>
            <div className={`bg-slate-950 border border-amber-500/20 rounded-lg p-3 mb-2 text-center ${payAtCounter ? "opacity-40" : ""}`}>
              <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80">Envia MBWay para</div>
              <div data-testid="socio-quotas-mbway" className="font-outfit text-xl font-bold text-amber-300">{club.mbway_phone || "—"}</div>
            </div>
            <label className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-amber-500/40 mb-4">
              <input
                data-testid="socio-quotas-counter"
                type="checkbox"
                checked={payAtCounter}
                onChange={(e) => setPayAtCounter(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-amber-500"
              />
              <span className="text-xs text-slate-200">
                <strong>Pagar ao balcão</strong> — pedes para pagar quando passares na ARD. O pedido fica pendente até a direção confirmar.
              </span>
            </label>
            <div className="grid grid-cols-3 gap-2 mb-4">
              {quotas.quotas.map((q) => {
                const isPaid = q.status === "paid";
                const isSel = selectedMonths.includes(q.month);
                return (
                  <button
                    key={q.month}
                    type="button"
                    disabled={isPaid}
                    data-testid={`quota-${q.month}`}
                    onClick={() => setSelectedMonths(isSel ? selectedMonths.filter((m) => m !== q.month) : [...selectedMonths, q.month])}
                    className={`text-xs px-2 py-2 rounded border ${
                      isPaid
                        ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 cursor-default"
                        : isSel
                        ? "bg-amber-500 text-slate-950 border-amber-500"
                        : "bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40"
                    }`}
                  >
                    <div className="font-bold">{q.label.split("/")[0]}</div>
                    <div className="text-[9px] mt-0.5">{isPaid ? "✓ Paga" : euro(q.amount)}</div>
                    {isPaid && q.paid_at && (
                      <div data-testid={`quota-paid-at-${q.month}`} className="text-[8px] text-slate-500 mt-0.5">
                        pago em {new Date(q.paid_at).toLocaleDateString("pt-PT")}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="bg-slate-950 border border-amber-500/20 rounded-lg p-3 mb-4 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-amber-400/80 font-bold">Total a pagar</span>
              <span data-testid="socio-quotas-total" className="font-outfit text-2xl font-bold text-amber-300">{euro(selectedMonths.length * (quotaSettings?.monthly_value || club.quota_monthly_value || 5))}</span>
            </div>

            <div className="border-t border-slate-800 pt-3 mb-4 space-y-3">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Valor da quota mensal (€)</label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    data-testid="socio-quota-monthly-input"
                    type="number"
                    min="1"
                    step="0.5"
                    value={monthlyValue}
                    onChange={(e) => setMonthlyValue(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
                  />
                  <button
                    type="button"
                    data-testid="socio-quota-monthly-save"
                    onClick={saveMonthlyQuota}
                    disabled={savingQuotaCfg}
                    className="px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-bold text-white disabled:opacity-40"
                  >Guardar</button>
                </div>
                <p className="text-[10px] text-slate-500 mt-1">Sugestão do clube: {euro(club.quota_monthly_value || 1)} · podes aumentar o teu contributo.</p>
              </div>
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                <div className="text-sm font-bold text-amber-200 flex items-center gap-1.5">
                  👔 Sócio Honorário {c.is_honorary && <span className="text-[10px] bg-amber-500/20 rounded-full px-2 py-0.5">ativo</span>}
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  Quota única anual (mínimo 20 €) que liquida automaticamente os 12 meses de {quotas.year}. Inclui convite automático para todos os eventos.
                </p>
                {!c.is_honorary && (quotaSettings?.honorary_self_activation ? (
                  <div className="mt-2 flex gap-2">
                    <input
                      data-testid="socio-honorary-value"
                      type="number"
                      min="20"
                      step="1"
                      value={honoraryValue}
                      onChange={(e) => setHonoraryValue(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm text-white"
                    />
                    <button
                      type="button"
                      data-testid="socio-honorary-activate"
                      onClick={activateHonorary}
                      disabled={savingQuotaCfg}
                      className="px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold disabled:opacity-40"
                    >Ativar e liquidar</button>
                  </div>
                ) : (
                  <p data-testid="socio-honorary-disabled" className="mt-2 text-[11px] text-amber-200/80 bg-slate-950/60 border border-amber-500/20 rounded-lg px-3 py-2">
                    A ativação na app está desativada por defeito — pede à direção para te atribuir o estatuto.
                  </p>
                ))}
              </div>
            </div>

            <div className="flex gap-2">
              <button onClick={() => setShowQuotas(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Cancelar</button>
              <button
                data-testid="socio-quotas-submit"
                onClick={submitQuotas}
                disabled={selectedMonths.length === 0}
                className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold"
              >
                {payAtCounter ? "Lançar na conta corrente" : "Enviar pedido MBWay"}
              </button>
            </div>
          </div>
        </div>
      )}

      {showAccess && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowAccess(false)}
          data-testid="socio-access-history-modal"
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center gap-2 mb-2">
              <Clock size={22} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold">Histórico de acessos</h3>
            </div>
            <p className="text-xs text-slate-400 mb-3">Entradas na tua área de sócio.</p>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {(data.access_history || []).length === 0 ? (
                <div className="text-center text-slate-500 py-8 text-sm">Sem acessos registados.</div>
              ) : data.access_history.map((a, idx) => (
                <div key={`${a.at}-${idx}`} className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-sm">
                  <span className="text-slate-300">{new Date(a.at).toLocaleString("pt-PT")}</span>
                  {idx === 0 && <span className="text-[10px] font-bold text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-2 py-0.5">mais recente</span>}
                </div>
              ))}
            </div>
            <button onClick={() => setShowAccess(false)} className="mt-3 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">Fechar</button>
          </div>
        </div>
      )}

      {quotaPrompt && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setQuotaPrompt(null)}
          data-testid="socio-quota-prompt-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <CalendarBlank size={22} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold">Cotas por regularizar</h3>
            </div>
            <p className="text-sm text-slate-300 mb-3" data-testid="socio-quota-prompt-text">
              Tens <strong className="text-amber-300">{quotaPrompt.list.length} cota(s) por regularizar</strong>. Antes do consumo, queres juntar alguma(s) cota(s) a este pedido (pagas todas juntas no balcão)?
            </p>
            <div className="space-y-1.5 mb-5 max-h-48 overflow-y-auto" data-testid="socio-quota-prompt-list">
              {quotaPrompt.list.map((q) => {
                const on = quotaSel.includes(q.month);
                return (
                  <label
                    key={q.month}
                    className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors ${on ? "bg-amber-500/10 border-amber-500/40" : "bg-slate-950/60 border-slate-800 hover:border-slate-700"}`}
                  >
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={() => setQuotaSel(on ? quotaSel.filter((x) => x !== q.month) : [...quotaSel, q.month])}
                      className="w-4 h-4 accent-amber-500"
                      data-testid={`socio-quota-prompt-check-${q.month}`}
                    />
                    <span className="flex-1 text-sm font-medium text-slate-200">{q.label}</span>
                    <span className="text-sm font-bold text-amber-300">{euro(q.amount)}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex gap-2">
              <button
                data-testid="socio-quota-prompt-no"
                onClick={() => openRequestAfterQuota([])}
                className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium"
              >
                Só o consumo
              </button>
              <button
                data-testid="socio-quota-prompt-yes"
                disabled={!quotaSel.length}
                onClick={() => openRequestAfterQuota(quotaSel)}
                className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 font-bold"
              >
                Juntar {quotaSel.length ? `${quotaSel.length} cota(s)` : ""} ao pedido
              </button>
            </div>
          </div>
        </div>
      )}

      {showDebtDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowDebtDetail(false)}
          data-testid="socio-debt-detail-modal"
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 max-h-[85vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <Receipt size={22} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold">O que está por pagar</h3>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {debtSales.length === 0 ? (
                <div className="text-center text-slate-500 py-8 text-sm">Sem consumos por pagar. 🎉</div>
              ) : debtSales.map((s) => (
                <div key={s.id} data-testid={`debt-sale-${s.id}`} className="rounded-lg px-3 py-2 border bg-rose-500/5 border-rose-500/15">
                  <div className="flex items-center justify-between">
                    <div className="text-xs text-slate-500">{new Date(s.created_at).toLocaleString("pt-PT")}{s.partial ? " · parcial" : ""}</div>
                    <div className="font-bold text-rose-300">{euro(s.total)}</div>
                  </div>
                  <ul className="text-xs text-slate-400 mt-1 space-y-0.5">
                    {(s.items || []).map((it, j) => (
                      <li key={j}>{it.quantity}× {it.product_name} · {euro(it.subtotal)}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <div className="bg-slate-950 border border-amber-500/20 rounded-lg p-3 my-3 flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-amber-400/80 font-bold">Total por pagar</span>
              <span className="font-outfit text-xl font-bold text-amber-300">{euro(debt)}</span>
            </div>
            <button onClick={() => setShowDebtDetail(false)} className="w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700">Fechar</button>
          </div>
        </div>
      )}

      {showTickets && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowTickets(false)}
          data-testid="socio-tickets-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-3">
              <Ticket size={22} weight="duotone" className="text-violet-400" />
              <h3 className="font-outfit text-xl font-semibold">Comprar bilhete</h3>
            </div>
            <div className="bg-slate-950 border border-violet-500/30 rounded-lg p-6 text-center mt-4">
              <p data-testid="socio-tickets-soon" className="text-sm text-violet-200 font-medium">
                A venda de bilhetes para o Estádio Dia Gonçalves estará disponível em breve.
              </p>
            </div>
            <button onClick={() => setShowTickets(false)} className="mt-4 w-full px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Fechar</button>
          </div>
        </div>
      )}

      {showMb && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowMb(false)}
          data-testid="mbway-modal"
        >
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              {mbForm.pay_at_counter ? <Storefront size={22} weight="duotone" className="text-amber-400" /> : <DeviceMobile size={22} weight="duotone" className="text-amber-400" />}
              <h3 className="font-outfit text-xl font-semibold">{mbForm.pay_at_counter ? "Pagar ao balcão" : "Pagar por MBWay"}</h3>
            </div>
            {mbForm.pay_at_counter ? (
              <div className="bg-slate-950 border border-amber-500/20 rounded-lg p-4 mb-5">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 mb-1">
                  Pagamento no balcão
                </div>
                <div className="text-xs text-slate-300 mt-1">
                  Passa no balcão da {club.name || "ARD Nespereira"} para pagar o teu consumo. O pedido fica pendente até a direção confirmar a receção do valor.
                </div>
              </div>
            ) : (
              <div className="bg-slate-950 border border-amber-500/20 rounded-lg p-4 mb-5">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80 mb-1">
                  Envia para
                </div>
                <div className="font-outfit text-2xl font-bold text-amber-300" data-testid="club-mbway-phone">
                  {club.mbway_phone || "Pede o nº na receção"}
                </div>
                <div className="text-xs text-slate-500 mt-2">
                  {club.name || "ARD Nespereira"} · usa este número no teu MBWay e depois preenche o formulário em baixo.
                </div>
              </div>
            )}
            <form onSubmit={submitMb} className="space-y-4">
              <div className="flex gap-2" data-testid="mbway-method-toggle">
                <button
                  type="button"
                  data-testid="mbway-method-mbway"
                  onClick={() => setMbForm((f) => ({ ...f, pay_at_counter: false }))}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${!mbForm.pay_at_counter ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
                >
                  <DeviceMobile size={14} weight="bold" /> MBWay
                </button>
                <button
                  type="button"
                  data-testid="mbway-method-counter"
                  onClick={() => setMbForm((f) => ({ ...f, pay_at_counter: true }))}
                  className={`flex-1 px-3 py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${mbForm.pay_at_counter ? "bg-amber-500 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
                >
                  <Storefront size={14} weight="bold" /> Balcão
                </button>
              </div>
              <Field label={mbForm.pay_at_counter ? "Valor a pagar €" : "Valor enviado €"} required>
                <input
                  data-testid="mbway-amount-input"
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={mbForm.amount}
                  onChange={(e) => setMbForm({ ...mbForm, amount: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </Field>
              {!mbForm.pay_at_counter && (
                <Field label="Nº MBWay usado para pagar" required>
                  <input
                    data-testid="mbway-phone-input"
                    required
                    value={mbForm.mbway_phone}
                    onChange={(e) => setMbForm({ ...mbForm, mbway_phone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </Field>
              )}

              {(c.points || 0) > 0 && (
                <div className="bg-green-500/5 border border-green-500/20 rounded-lg p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-400/80">Descontar pontos</span>
                    <div className="flex gap-2" data-testid="mbway-points-toggle">
                      {[{ v: false, l: "Não" }, { v: true, l: "Sim" }].map((o) => (
                        <button
                          key={o.l}
                          type="button"
                          data-testid={`mbway-points-${o.v ? "sim" : "nao"}`}
                          onClick={() => setMbForm((f) => ({ ...f, use_points: o.v, points_to_use: o.v && !f.points_to_use ? Math.min(c.points, 5) : f.points_to_use }))}
                          className={`px-3 py-1 rounded-md text-xs font-bold ${mbForm.use_points === o.v ? "bg-green-500 text-slate-950" : "bg-slate-800 text-slate-300 hover:bg-slate-700"}`}
                        >{o.l}</button>
                      ))}
                    </div>
                  </div>
                  <div className="text-xs text-slate-500">
                    Disponíveis: <strong className="text-green-300">{c.points}</strong> · 5 pts = 1 €
                  </div>
                  {mbForm.use_points && (
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Descontar Pontos</label>
                      <input
                        data-testid="mbway-points-input"
                        type="number"
                        min="1"
                        max={c.points}
                        required
                        value={mbForm.points_to_use}
                        onChange={(e) => setMbForm({ ...mbForm, points_to_use: e.target.value })}
                        className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-green-500/50"
                      />
                      <div className="mt-2 flex items-center justify-between text-xs">
                        <span className="text-slate-500">Valor dos pontos:</span>
                        <span className="font-bold text-green-300">{euro((Number(mbForm.points_to_use) || 0) / 5)}</span>
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="bg-slate-950 border border-amber-500/20 rounded-lg p-3 flex items-center justify-between">
                <span className="text-[10px] uppercase tracking-wider text-amber-400/80 font-bold">Total a abater</span>
                <span data-testid="mbway-total-credit" className="font-outfit text-xl font-bold text-amber-300">
                  {euro((Number(mbForm.amount) || 0) + (mbForm.use_points ? (Number(mbForm.points_to_use) || 0) / 5 : 0))}
                </span>
              </div>

              <Field label="Nota (opcional)">
                <input
                  value={mbForm.note}
                  onChange={(e) => setMbForm({ ...mbForm, note: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </Field>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMb(false)}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium"
                >
                  Cancelar
                </button>
                <button
                  data-testid="mbway-submit-btn"
                  type="submit"
                  className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold"
                >
                  {mbForm.pay_at_counter ? "Enviar pedido ao balcão" : "Enviar pedido"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showCard && <SocioDigitalCard client={c} onClose={() => setShowCard(false)} />}

      {showMerch && <SocioMerch onClose={() => setShowMerch(false)} />}

      {showFamily && <SocioFamily titular={c} onClose={() => setShowFamily(false)} />}

      {showPin && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowPin(false)} data-testid="socio-pin-modal">
          <form onClick={(e) => e.stopPropagation()} onSubmit={submitPinChange} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-sm p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Key size={22} weight="duotone" className="text-sky-400" />
              <h3 className="font-outfit text-xl font-semibold">Mudar PIN</h3>
            </div>
            <p className="text-xs text-slate-400">PIN de 4 a 6 dígitos, diferente do atual.</p>
            <div className="space-y-3">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">PIN atual</label>
                <input
                  data-testid="socio-pin-current"
                  type="password"
                  inputMode="numeric"
                  required
                  value={pinForm.current}
                  onChange={(e) => setPinForm({ ...pinForm, current: e.target.value })}
                  className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  placeholder="••••"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Novo PIN</label>
                <input
                  data-testid="socio-pin-new"
                  type="password"
                  inputMode="numeric"
                  required
                  minLength={4}
                  maxLength={6}
                  value={pinForm.next}
                  onChange={(e) => setPinForm({ ...pinForm, next: e.target.value })}
                  className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  placeholder="••••"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Confirmar novo PIN</label>
                <input
                  data-testid="socio-pin-confirm"
                  type="password"
                  inputMode="numeric"
                  required
                  value={pinForm.confirm}
                  onChange={(e) => setPinForm({ ...pinForm, confirm: e.target.value })}
                  className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white tracking-widest focus:outline-none focus:ring-2 focus:ring-sky-500/50"
                  placeholder="••••"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setShowPin(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-medium">Cancelar</button>
              <button data-testid="socio-pin-submit" type="submit" className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold">Alterar PIN</button>
            </div>
          </form>
        </div>
      )}

      {/* As Minhas Presenças — calendário do mês + streak */}
      {showPresences && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4" onClick={() => setShowPresences(false)} data-testid="socio-presences-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2 mb-3">
              <CalendarBlank size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold flex-1">As Minhas Presenças</h3>
              <button onClick={() => setShowPresences(false)} className="p-1.5 rounded bg-slate-800"><X size={14} weight="bold" /></button>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Conta como presença cada dia com pelo menos um pedido servido na sede. A sequência reinicia quando há um dia sem registo.
            </p>
            <PresenceCalendar data={presences} onMonthChange={(m) => loadPresences(m)} />
          </div>
        </div>
      )}

      {/* Pop-up de progresso do streak (em tempo real quando o pedido é servido) */}
      {presencePopup && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/85 backdrop-blur-sm p-4" onClick={dismissPresencePopup} data-testid="socio-presence-popup">
          <div onClick={(e) => e.stopPropagation()} className="bg-gradient-to-br from-emerald-600/20 via-slate-900 to-amber-500/15 border border-emerald-500/40 rounded-2xl w-full max-w-md p-6 text-center">
            <div className="text-5xl mb-2">🏆</div>
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-300/80">Presença registada</div>
            <p className="mt-2 text-lg font-outfit font-semibold text-slate-100" data-testid="socio-presence-popup-text">
              Bateste mais um penalty! <span className="text-amber-300">{presencePopup.streak} dia{presencePopup.streak === 1 ? "" : "s"} seguido{presencePopup.streak === 1 ? "" : "s"}</span> a marcar golo.
              {presencePopup.next_reward_day
                ? ` Faltam ${presencePopup.days_to_next} dia${presencePopup.days_to_next === 1 ? "" : "s"} para limpares a próxima recompensa em pontos.`
                : " Já levantaste todas as recompensas do streak."}
              {" "}Nem o presidente tem tanta assiduidade! 😜🏆
            </p>
            {presencePopup.reward_points > 0 && (
              <div className="mt-3 text-sm font-bold text-emerald-300">
                {presencePopup.reward_status === "granted"
                  ? `+${presencePopup.reward_points} pontos creditados`
                  : "Recompensa bloqueada até regularizares as cotas"}
              </div>
            )}
            <button
              data-testid="socio-presence-popup-close"
              onClick={dismissPresencePopup}
              className="mt-4 w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold"
            >
              Vamos a isso!
            </button>
          </div>
        </div>
      )}

      {/* Tabela de Feitos — só cotas em dia */}
      {showRankings && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto" onClick={() => setShowRankings(false)} data-testid="socio-rankings-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-4xl p-5 my-6">
            <div className="flex items-center gap-2 mb-3">
              <Trophy size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold flex-1">Tabela de Feitos</h3>
              <button onClick={() => setShowRankings(false)} className="p-1.5 rounded bg-slate-800"><X size={14} weight="bold" /></button>
            </div>
            {!rankings ? (
              <div className="text-sm text-slate-500 py-8 text-center">A carregar rankings...</div>
            ) : rankings.allowed ? (
              <RankingsBoard data={rankings} />
            ) : (
              <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-5 text-center" data-testid="socio-rankings-locked">
                <div className="text-4xl mb-2">🔒</div>
                <p className="text-sm text-amber-200">{rankings.reason}</p>
              </div>
            )}
            <div className="mt-4 pt-4 border-t border-slate-800 flex items-center gap-2">
              <input
                id="socio-ranking-privacy-modal"
                type="checkbox"
                checked={rankings?.show_in_rankings !== false}
                disabled={savingPrivacy || !rankings}
                onChange={(e) => setRankingPrivacy(e.target.checked)}
                className="accent-amber-500"
              />
              <label htmlFor="socio-ranking-privacy-modal" className="text-xs text-slate-400 cursor-pointer">
                Aparecer nos Rankings do Clube (desativado = Anónimo)
              </label>
            </div>
          </div>
        </div>
      )}

      {/* 🏆 ARD NESPEREIRA — Historial, Palmarés e Arquivo Documental */}
      {showArchive && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/85 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setShowArchive(false)}
          data-testid="socio-archive-modal"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-3xl my-6">
            <div className="flex items-center justify-end mb-2">
              <button onClick={() => setShowArchive(false)} className="p-2 rounded bg-slate-800 text-slate-300">
                <X size={14} weight="bold" />
              </button>
            </div>
            <ClubArchive scope="socio" />
          </div>
        </div>
      )}

      <LagartoAmarelo scope="socio" />
    </div>
  );
}

const Field = ({ label, required, children }) => (
  <div>
    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 mb-1.5">
      {label} {required && <span className="text-rose-400">*</span>}
    </div>
    {children}
  </div>
);
