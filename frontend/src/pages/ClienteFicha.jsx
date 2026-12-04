import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import api, { euro, formatApiErrorDetail } from "../lib/api";
import { printReceipt as printReceiptA6 } from "../lib/receipt";
import { printCreditNoteTicket } from "../lib/tickets";
import PaymentModal from "../components/PaymentModal";
import SecondCopyDialog from "../components/SecondCopyDialog";
import QuotaBall from "../components/QuotaBall";
import PresenceCalendar from "../components/PresenceCalendar";
import BadgesGrid from "../components/BadgesGrid";
import {
  ArrowLeft,
  CaretLeft,
  CaretRight,
  CurrencyEur,
  ShoppingBag,
  Receipt,
  Medal,
  WhatsappLogo,
  EnvelopeSimple,
  ChatCircleText,
  Star,
  PencilSimple,
  Check,
  X as XIcon,
  Coins,
  Plus,
  Minus,
  Trash,
  Storefront,
  MagnifyingGlass,
  Wine,
  ArrowClockwise,
  Printer,
  Phone,
  MapPin,
  Camera,
  CalendarBlank,
  Crown,
  Key,
  Users,
  ShieldCheck,
  Clock,
  ClockCounterClockwise,
} from "@phosphor-icons/react";
import { toast } from "sonner";
import { useAuth } from "../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function ClienteFicha() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const canEditAll = user?.role === "admin" || user?.role === "tesoureiro" || user?.role === "presidente";
  const canEditAny = !!user;
  const canCancelSale = !!user; // funcionários até 24h (backend faz cumprir)
  const canEditSale = !!user;
  // Funcionários também podem lançar cotas na conta corrente (extornar é só direção/tesouraria)
  const canLaunchQuotas = !!user;
  const canDeleteClient = user?.role === "admin";
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [showPay, setShowPay] = useState(false);
  const [payPrefill, setPayPrefill] = useState(null); // pré-seleção de itens para o modal de pagamento
  const [notifyPayment, setNotifyPayment] = useState(null);
  // 2ª via: escolher entre enviar ao sócio do ticket ou apenas visualizar
  const [secondCopyTx, setSecondCopyTx] = useState(null);
  const [showEdit, setShowEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    contact: "",
    email: "",
    morada: "",
    note: "",
    member_number: "",
    is_member: false,
    is_honorary: false,
    pin: "",
    direction_role: "",
    direction_history: [],
    is_minor: false,
    family_head_client_id: "",
    consumption_limit: "",
    orders_unblocked: false,
  });
  const [titulares, setTitulares] = useState([]);
  // Sell modal state
  const [showSell, setShowSell] = useState(false);
  const [products, setProducts] = useState([]);
  const [cart, setCart] = useState({});
  const [sellSearch, setSellSearch] = useState("");
  // Edit payment modal
  const [editPay, setEditPay] = useState(null); // payment object
  const [editPayForm, setEditPayForm] = useState({ amount: "", note: "" });
  // Report modal
  const [showReport, setShowReport] = useState(false);
  const [reportRange, setReportRange] = useState({ from: "", to: "" });
  // Edit sale modal (alter itens + transferir cliente)
  const [editSale, setEditSale] = useState(null);
  const [editSaleItems, setEditSaleItems] = useState({}); // {product_id: qty}
  const [editSaleReason, setEditSaleReason] = useState(""); // motivo da exclusão (funcionários)
  const [editSaleClient, setEditSaleClient] = useState("");
  const [allClients, setAllClients] = useState([]);
  const [editSaleSearch, setEditSaleSearch] = useState("");
  // Filtro temporal (Hoje por defeito) — afecta o cartão Consumo e o Histórico
  const [timeFilter, setTimeFilter] = useState("today");
  // Cotas mensais (só sócios)
  const [quotas, setQuotas] = useState(null); // {year, quotas:[12]}
  const [quotaYear, setQuotaYear] = useState(new Date().getFullYear());
  const [quotaSelection, setQuotaSelection] = useState({}); // {month: true}
  // Foto / data nascimento (admin/tesoureiro)
  const [showProfileExtra, setShowProfileExtra] = useState(false);
  const [profileForm, setProfileForm] = useState({ birthday: "", photo_data: "" });
  const [showAccess, setShowAccess] = useState(false);
  const [showPresences, setShowPresences] = useState(false);
  const [presences, setPresences] = useState(null);
  const [showBadges, setShowBadges] = useState(false);
  const [badges, setBadges] = useState(null);
  // Lista ordenada por nome para navegar entre fichas (anterior / seguinte)
  const [navList, setNavList] = useState([]);

  useEffect(() => {
    let alive = true;
    api
      .get("/clients")
      .then(({ data }) => {
        if (!alive) return;
        const sorted = [...data].sort((a, b) =>
          (a.name || "").localeCompare(b.name || "", "pt", { sensitivity: "base" })
        );
        setNavList(sorted.map((c) => ({ id: c.id, name: c.name })));
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const openBadges = async () => {
    setShowBadges(true);
    setBadges(null);
    try {
      const { data } = await api.get(`/clients/${id}/badges`);
      setBadges(data);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const openPresences = async () => {
    setShowPresences(true);
    setPresences(null);
    try {
      const { data } = await api.get(`/clients/${id}/presences`);
      setPresences(data);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const loadQuotas = async (year = quotaYear) => {
    try {
      const { data } = await api.get(`/clients/${id}/quotas`, { params: { year } });
      setQuotas(data);
      setQuotaSelection({});
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const submitQuotaPayment = async () => {
    const months = Object.entries(quotaSelection).filter(([, v]) => v).map(([m]) => Number(m));
    if (!months.length) return toast.error("Seleciona pelo menos um mês");
    try {
      await api.post("/quotas/pay", { client_id: id, year: quotaYear, months });
      toast.success(`${months.length} cota(s) lançadas na conta corrente`);
      await loadQuotas(quotaYear);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const reverseQuotaPayment = async () => {
    const months = Object.entries(quotaSelection).filter(([, v]) => v).map(([m]) => Number(m));
    if (!months.length) return toast.error("Seleciona pelo menos um mês");
    if (!window.confirm(`Extornar ${months.length} cota(s) de ${quotaYear}? O valor sai/volta para a conta corrente do sócio.`)) return;
    try {
      const { data: res } = await api.post("/quotas/reverse", { client_id: id, year: quotaYear, months });
      const total = (res.credited || 0) + (res.unbilled || 0);
      toast.success(`Extorno concluído · ${euro(total)} movido(s) na conta corrente`);
      setQuotaSelection({});
      await loadQuotas(quotaYear);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const openProfileExtra = () => {
    const c = data.client;
    setProfileForm({ birthday: c.birthday || "", photo_data: "" });
    setShowProfileExtra(true);
  };

  const onProfilePhoto = (file) => {
    if (!file) return;
    if (file.size > 1_200_000) return toast.error("Imagem demasiado grande (máx 1 MB)");
    const reader = new FileReader();
    reader.onload = () => setProfileForm((f) => ({ ...f, photo_data: reader.result }));
    reader.readAsDataURL(file);
  };

  const submitProfileExtra = async (e) => {
    e.preventDefault();
    try {
      const body = {};
      if (profileForm.birthday !== (data.client.birthday || "")) body.birthday = profileForm.birthday;
      if (profileForm.photo_data) body.photo_data = profileForm.photo_data;
      if (!Object.keys(body).length) return toast.error("Sem alterações");
      await api.put(`/clients/${id}/profile-extra`, body);
      toast.success("Perfil atualizado");
      setShowProfileExtra(false);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const clearProfilePhoto = async () => {
    if (!window.confirm("Remover a foto deste sócio?")) return;
    try {
      await api.put(`/clients/${id}/profile-extra`, { clear_photo: true });
      toast.success("Foto removida");
      setShowProfileExtra(false);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  // Extracto de pontos
  const [pointsHistory, setPointsHistory] = useState([]);
  const [showPointsHistory, setShowPointsHistory] = useState(false);
  const [showDebtDetail, setShowDebtDetail] = useState(false);

  const loadPointsHistory = async () => {
    try {
      const { data } = await api.get(`/clients/${id}/points-history`);
      // Endpoint devolve { items:[], client:{} }
      const items = Array.isArray(data) ? data : (data.items || []);
      setPointsHistory(items);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    if (data?.client?.is_member) loadQuotas(quotaYear);
    // eslint-disable-next-line
  }, [data?.client?.id, quotaYear]);

  useEffect(() => {
    if (id) loadPointsHistory();
    // eslint-disable-next-line
  }, [id]);
  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get(`/clients/${id}`);
      setData(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line
  }, [id]);

  const reversePayment = async (p) => {
    if (!window.confirm(`Estornar pagamento de ${euro(p.total_credited || p.amount)}?`)) return;
    try {
      await api.post(`/payments/${p.id}/reverse`);
      toast.success("Pagamento estornado");
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const canReversePayment = (p) => {
    if (!user) return false;
    if (canEditAll) return true;
    if (p.user_email !== user.email) return false;
    const created = new Date(p.created_at).getTime();
    return (Date.now() - created) < 5 * 60 * 1000;
  };

  const sendNotification = async (channel) => {
    try {
      const { data } = await api.post("/notify/payment", {
        payment_id: notifyPayment.id,
        channel,
      });
      if (channel === "email") {
        if (data.sent) toast.success(`Email enviado para ${data.to}`);
        else toast.message("Resend não está configurado", { description: "Adiciona RESEND_API_KEY para ativar envio automático." });
      } else if (data.url) {
        window.open(data.url, "_blank");
        toast.success(`A abrir ${channel === "whatsapp" ? "WhatsApp" : "SMS"}...`);
      }
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const openSell = async () => {
    try {
      const { data } = await api.get("/products");
      setProducts(data);
      setCart({});
      setShowSell(true);
    } catch (e) {
      toast.error("Não foi possível carregar produtos");
    }
  };

  const sellAddItem = (p) => {
    const cur = cart[p.id] || 0;
    if (cur >= p.quantity) return toast.error(`Stock máximo: ${p.quantity}`);
    setCart({ ...cart, [p.id]: cur + 1 });
  };
  const sellDecItem = (pid) => {
    const cur = cart[pid] || 0;
    if (cur <= 1) {
      const c = { ...cart };
      delete c[pid];
      setCart(c);
    } else setCart({ ...cart, [pid]: cur - 1 });
  };
  const sellRemoveItem = (pid) => {
    const c = { ...cart };
    delete c[pid];
    setCart(c);
  };
  const sellTotal = Object.entries(cart).reduce((s, [pid, qty]) => {
    const p = products.find((x) => x.id === pid);
    return s + (p ? p.price * qty : 0);
  }, 0);
  const submitSale = async () => {
    const items = Object.entries(cart).map(([pid, qty]) => ({ product_id: pid, quantity: qty }));
    if (!items.length) return toast.error("Carrinho vazio");
    try {
      await api.post("/sales", { client_id: id, items });
      toast.success(`Venda registada · ${euro(sellTotal)}`);
      setShowSell(false);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const cancelSale = async (sale) => {
    if (!window.confirm(`Cancelar esta venda de ${euro(sale.total)}? O stock será reposto.`)) return;
    try {
      await api.delete(`/sales/${sale.id}`);
      toast.success("Venda cancelada · stock reposto");
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const openEditSale = async (sale) => {
    try {
      const [pRes, cRes] = await Promise.all([api.get("/products"), api.get("/clients")]);
      setProducts(pRes.data);
      setAllClients(cRes.data);
      const items = {};
      sale.items.forEach((it) => { items[it.product_id] = it.quantity; });
      setEditSaleItems(items);
      setEditSaleClient(sale.client_id);
      setEditSaleReason("");
      setEditSale(sale);
      setEditSaleSearch("");
    } catch (e) {
      toast.error("Erro a carregar produtos/clientes");
    }
  };

  const submitEditSale = async () => {
    const items = Object.entries(editSaleItems)
      .filter(([, qty]) => qty > 0)
      .map(([product_id, quantity]) => ({ product_id, quantity }));
    if (!items.length) return toast.error("Tem de existir pelo menos 1 item");
    const body = { items };
    if (editSaleClient && editSaleClient !== editSale.client_id) body.client_id = editSaleClient;
    const originalQty = (editSale?.items || []).reduce((a, it) => a + it.quantity, 0);
    const newQty = items.reduce((a, it) => a + it.quantity, 0);
    const removes = newQty < originalQty;
    if (user?.role === "funcionario" && removes) {
      if (!editSaleReason.trim()) return toast.error("Indica o motivo da exclusão dos itens");
      body.removal_reason = editSaleReason.trim();
    }
    try {
      await api.put(`/sales/${editSale.id}`, body);
      const transferred = body.client_id && body.client_id !== id;
      toast.success(transferred ? "Venda transferida para outro cliente" : "Venda atualizada");
      setEditSale(null);
      if (transferred) {
        // saiu desta ficha
        navigate(`/clientes/${id}`); // recarrega
        await load();
      } else {
        await load();
      }
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const openEditPay = (p) => {
    setEditPay(p);
    setEditPayForm({ amount: String(Number(p.amount || 0).toFixed(2)), note: p.note || "" });
  };

  const submitEditPay = async (e) => {
    e.preventDefault();
    try {
      await api.put(`/payments/${editPay.id}`, {
        amount: parseFloat(editPayForm.amount || 0),
        note: editPayForm.note || "",
      });
      toast.success("Pagamento atualizado");
      setEditPay(null);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const deletePayment = async (p) => {
    if (!window.confirm(`Eliminar pagamento de ${euro(p.amount)}? A dívida será reposta.`)) return;
    try {
      await api.delete(`/payments/${p.id}`);
      toast.success("Pagamento eliminado · dívida reposta");
      setEditPay(null);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const coveredSalesDocs = (tx) => {
    if ((tx.covered_docs || []).length) return tx.covered_docs;
    return (tx.sale_tx_numbers || [])
      .map((n) => (data?.sales || []).find((s) => s.tx_number === n))
      .filter(Boolean);
  };

  const printTransaction = (tx) => {
    if (!tx || !tx.tx_number) {
      return toast.error("Transação sem nº — não pode ser impressa individualmente");
    }
    const res = printReceiptA6(tx, {
      client: data?.client,
      quotaStatus: data?.client?.quota_status,
      coveredSales: tx.sale_tx_numbers || [],
      coveredSalesDocs: coveredSalesDocs(tx),
      secondCopy: true,
    });
    if (!res.ok) toast.error("Permite popups");
  };

  const printReceipt = () => {
    if (!notifyPayment) return;
    const res = printReceiptA6(notifyPayment, {
      client: data?.client,
      quotaStatus: data?.client?.quota_status,
      coveredSales: notifyPayment.sale_tx_numbers || [],
      coveredSalesDocs: coveredSalesDocs(notifyPayment),
      secondCopy: false,
    });
    if (!res.ok) toast.error("Permite popups para imprimir");
  };

  const printReport = async () => {
    try {
      const params = {};
      if (reportRange.from) params.date_from = reportRange.from;
      if (reportRange.to) params.date_to = reportRange.to;
      const { data } = await api.get(`/reports/client/${id}`, { params });
      const w = window.open("", "_blank");
      if (!w) return toast.error("Permite popups para imprimir");
      const rows = [
        ...data.sales.map((s) => ({ d: s.created_at, t: "Consumo", desc: s.items.map((it) => `${it.quantity}× ${it.product_name}`).join(", "), v: -s.total })),
        ...data.payments.map((p) => ({ d: p.created_at, t: "Pagamento", desc: p.note || (p.source || "—"), v: +(p.total_credited || p.amount) })),
      ].sort((a, b) => (a.d < b.d ? -1 : 1));
      const fmtD = (iso) => new Date(iso).toLocaleString("pt-PT");
      const periodLabel = `${reportRange.from || "início"} → ${reportRange.to || "hoje"}`;
      w.document.write(`<!doctype html><html><head><meta charset="utf-8"/><title>Conta-corrente · ${data.client.name}</title>
<style>
  *{box-sizing:border-box}
  body{font-family:Arial,Helvetica,sans-serif;color:#0f172a;margin:24px;font-size:13px}
  header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #15803d;padding-bottom:14px;margin-bottom:16px}
  .brand{font-size:20px;font-weight:800;letter-spacing:.15em;color:#15803d}
  .sub{font-size:10px;letter-spacing:.3em;color:#666}
  h1{font-size:18px;margin:0}
  table{width:100%;border-collapse:collapse;margin-top:8px}
  th,td{padding:8px 10px;border-bottom:1px solid #e5e7eb;text-align:left;font-size:12px}
  th{background:#f3f4f6;text-transform:uppercase;letter-spacing:.08em;font-size:10px;color:#444}
  .right{text-align:right}
  .neg{color:#b91c1c}
  .pos{color:#15803d}
  .totals{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:20px}
  .card{background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:12px}
  .card .lbl{font-size:10px;color:#666;text-transform:uppercase;letter-spacing:.15em}
  .card .val{font-size:18px;font-weight:800;margin-top:4px}
  footer{margin-top:24px;padding-top:12px;border-top:1px solid #e5e7eb;font-size:10px;color:#666;display:flex;justify-content:space-between}
  .meta{font-size:11px;color:#555;margin-top:4px}
  @media print{ button{display:none} body{margin:12mm} }
</style></head><body>
  <header>
    <div>
      <div class="brand">${data.club_name || "ARD NESPEREIRA"}</div>
      <div class="sub">CONTA-CORRENTE · CLIENTE</div>
    </div>
    <div style="text-align:right">
      <h1>${data.client.name}</h1>
      <div class="meta">${data.client.member_number ? `Nº Sócio: ${data.client.member_number} · ` : ""}${data.client.contact || ""}${data.client.email ? " · "+data.client.email : ""}</div>
      <div class="meta">Período: <strong>${periodLabel}</strong></div>
      <div class="meta">Emitido em ${new Date(data.generated_at).toLocaleString("pt-PT")}</div>
    </div>
  </header>
  <table>
    <thead><tr><th>Data</th><th>Tipo</th><th>Descrição</th><th class="right">Valor</th></tr></thead>
    <tbody>
      ${rows.length === 0 ? `<tr><td colspan="4" style="text-align:center;color:#666;padding:24px">Sem movimentos no período</td></tr>` : ""}
      ${rows.map((r) => `<tr><td>${fmtD(r.d)}</td><td>${r.t}</td><td>${r.desc}</td><td class="right ${r.v < 0 ? "neg" : "pos"}"><strong>${r.v < 0 ? "-" : "+"}${euro(Math.abs(r.v))}</strong></td></tr>`).join("")}
    </tbody>
  </table>
  <div class="totals">
    <div class="card"><div class="lbl">Total consumido</div><div class="val neg">${euro(data.totals.sales)}</div></div>
    <div class="card"><div class="lbl">Total pago</div><div class="val pos">${euro(data.totals.paid)}</div></div>
    <div class="card"><div class="lbl">Em dívida (período)</div><div class="val">${euro(Math.max(data.totals.diff, 0))}</div></div>
  </div>
  <div class="meta" style="margin-top:18px">Saldo atual em dívida: <strong>${euro(Math.max(data.client.balance || 0, 0))}</strong> · Pontos: <strong>${data.client.points || 0}</strong></div>
  <footer>
    <span>${data.club_name}</span>
    <span><button onclick="window.print()">Imprimir</button></span>
  </footer>
  <script>setTimeout(()=>window.print(),300);</script>
</body></html>`);
      w.document.close();
      setShowReport(false);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const deleteClient = async () => {
    if (!window.confirm(`Eliminar definitivamente "${data?.client?.name}"? Esta ação não pode ser revertida.`)) return;
    try {
      await api.delete(`/clients/${id}`);
      toast.success("Cliente eliminado");
      navigate("/clientes");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  const openEdit = async () => {
    const c = data.client;
    setEditForm({
      name: c.name || "",
      contact: c.contact || "",
      email: c.email || "",
      morada: c.morada || "",
      note: c.note || "",
      member_number: c.member_number || "",
      is_member: !!c.is_member,
      is_honorary: !!c.is_honorary,
      pin: "",
      direction_role: c.direction_role || "",
      direction_history: (c.direction_history || []).map((h) => ({ role: h.role || "", start_year: h.start_year || "", end_year: h.end_year || "" })),
      is_minor: !!c.is_minor,
      family_head_client_id: c.family_head_client_id || "",
      consumption_limit: c.consumption_limit != null ? String(c.consumption_limit) : "",
      orders_unblocked: !!c.orders_unblocked,
    });
    setShowEdit(true);
    // Titulares para escolher a tutela (só admin/tesoureiro)
    if (user?.role === "admin" || user?.role === "tesoureiro") {
      try {
        const { data: all } = await api.get("/clients");
        setTitulares((all || []).filter((x) => x.is_member && x.id !== c.id));
      } catch { /* ignore */ }
    }
  };

  const submitEdit = async (e) => {
    e.preventDefault();
    const body = {};
    const c = data.client;
    const canEditName = canEditAll || !c.is_member; // funcionário só pode editar nome se NÃO for sócio
    if (canEditAll) {
      body.note = editForm.note || null;
      body.member_number = editForm.member_number || null;
      body.is_member = editForm.is_member;
      body.is_honorary = !!editForm.is_honorary;
      if (editForm.pin) body.pin = editForm.pin;
      body.direction_role = editForm.direction_role || ""; // "" limpa o cargo no backend
      body.orders_unblocked = !!editForm.orders_unblocked;
      // Tutela de menor: criar/alterar (" " vazio = sem tutela); sócio titular definido no backend
      if (user?.role === "admin" || user?.role === "tesoureiro") {
        body.is_minor = editForm.is_minor;
        body.family_head_client_id = editForm.family_head_client_id || ""; // "" limpa a tutela no backend
        body.consumption_limit = editForm.consumption_limit === "" ? "" : Number(editForm.consumption_limit);
      }
      body.direction_history = (editForm.direction_history || [])
        .filter((h) => h.role || h.start_year)
        .map((h) => ({ role: h.role, start_year: Number(h.start_year) || null, end_year: h.end_year ? Number(h.end_year) : null }));
    }
    if (canEditName) body.name = editForm.name;
    body.contact = editForm.contact || null;
    body.email = editForm.email || null;
    body.morada = editForm.morada || null;
    try {
      await api.put(`/clients/${id}`, body);
      toast.success("Ficha atualizada");
      setShowEdit(false);
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  if (loading || !data)
    return <div className="p-12 text-slate-500">A carregar...</div>;

  const { client: c, sales, payments } = data;
  // Arredonda aos cêntimos: resíduos de vírgula flutuante (ex.: -3,55e-15)
  // não devem aparecer como crédito a favor nem como dívida.
  const balance = Number((c.balance || 0).toFixed(2));
  const debt = Math.max(balance, 0);
  const credit = Math.max(-balance, 0);

  const refundCredit = async () => {
    if (!window.confirm(`Devolver ${euro(credit)} em numerário ao cliente ${c.name}?`)) return;
    try {
      const { data: pay } = await api.post(`/clients/${id}/refund-credit`);
      toast.success(`Devolvidos ${euro(pay.amount)} em numerário (tx #${pay.tx_number})`);
      // Nota de crédito para impressão, com origem e itens do valor devolvido
      if (pay?.tx_number) printCreditNoteTicket(pay, { clientName: c.name });
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail));
    }
  };

  // Marcar cada venda como paga/em dívida.
  // Step 1: pagamentos com sale_ids específicos marcam directamente
  // Step 2: pagamentos sem sale_ids contribuem para um "pool" FIFO sobre as restantes vendas
  const targetedPaid = new Set();
  let pool = 0;
  payments.forEach((p) => {
    if (p.sale_ids && p.sale_ids.length) {
      p.sale_ids.forEach((sid) => targetedPaid.add(sid));
    } else {
      pool += Number(p.total_credited || p.amount || 0);
    }
  });
  const salesAsc = [...sales].sort((a, b) => (a.created_at < b.created_at ? -1 : 1));
  const paidStatus = {}; // sale_id → 'paid' | 'partial' | 'open'
  salesAsc.forEach((s) => {
    if (targetedPaid.has(s.id)) {
      paidStatus[s.id] = "paid";
      return;
    }
    if (pool >= s.total - 1e-9) {
      paidStatus[s.id] = "paid";
      pool -= s.total;
    } else if (pool > 1e-9) {
      paidStatus[s.id] = "partial";
      pool = 0;
    } else {
      paidStatus[s.id] = "open";
    }
  });
  // Subset of unpaid sales (open or partial) for payment modal breakdown
  const unpaidSales = sales.filter((s) => paidStatus[s.id] !== "paid");

  // Regras de edição da venda (espelham o backend): 24h se servida pelo próprio;
  // se não foi ele, só em vendas por pagar e (após 5 min) sem excluir/descontar itens.
  const esAgeMs = editSale ? Date.now() - new Date(editSale.created_at).getTime() : 0;
  const esServedBySelf = editSale ? editSale.user_email === user?.email : false;
  const esPaid = editSale ? paidStatus[editSale.id] === "paid" : false;
  const esCanEdit = editSale
    ? canEditAll || (esServedBySelf ? esAgeMs <= 86400000 : !esPaid)
    : false;
  const esCanRemove = editSale
    ? canEditAll || (esServedBySelf ? esAgeMs <= 86400000 : (!esPaid && esAgeMs <= 300000))
    : false;
  const esOriginalQty = editSale ? editSale.items.reduce((a, it) => a + it.quantity, 0) : 0;
  const esNewQty = Object.values(editSaleItems).reduce((a, q) => a + q, 0);
  const esHasRemoval = esNewQty < esOriginalQty;

  // Filtro temporal (Hoje por defeito) para Consumo e Histórico
  const inRange = (iso) => {
    if (timeFilter === "all") return true;
    const d = new Date(iso);
    const now = new Date();
    if (timeFilter === "today") return d.toDateString() === now.toDateString();
    if (timeFilter === "week") {
      const ago = new Date(now); ago.setDate(now.getDate() - 7);
      return d >= ago;
    }
    if (timeFilter === "month") return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    if (timeFilter === "year") return d.getFullYear() === now.getFullYear();
    return true;
  };
  const filteredSales = sales.filter((s) => inRange(s.created_at));
  // Build a timeline of sales + payments
  const events = [
    ...sales.filter((s) => inRange(s.created_at)).map((s) => ({ type: "sale", date: s.created_at, ...s })),
    ...payments.filter((p) => inRange(p.created_at)).map((p) => ({ type: "payment", date: p.created_at, ...p })),
  ].sort((a, b) => (a.date < b.date ? 1 : -1));

  const navIndex = navList.findIndex((n) => n.id === id);
  const prevClient = navIndex > 0 ? navList[navIndex - 1] : null;
  const nextClient = navIndex >= 0 && navIndex < navList.length - 1 ? navList[navIndex + 1] : null;

  return (
    <div className="p-6 md:p-10 animate-in" data-testid="ficha-page">
      <div className="flex items-center gap-3 flex-wrap mb-6">
        <Link
          to="/clientes"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-amber-400"
          data-testid="back-to-clientes"
        >
          <ArrowLeft size={16} /> Voltar
        </Link>
        <button
          data-testid="ficha-refresh-btn"
          onClick={load}
          title="Atualizar dados"
          className="inline-flex items-center gap-2 text-sm text-slate-400 hover:text-amber-400"
        >
          <ArrowClockwise size={16} /> Refresh
        </button>
        <div className="flex items-center gap-1 sm:ml-2" data-testid="ficha-nav">
          {prevClient ? (
            <Link
              to={`/clientes/${prevClient.id}`}
              data-testid="ficha-prev-btn"
              title={`Anterior: ${prevClient.name}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800/60 text-slate-300 hover:bg-amber-500/15 hover:text-amber-300 transition-colors text-sm"
            >
              <CaretLeft size={14} weight="bold" /> Anterior
            </Link>
          ) : (
            <span
              data-testid="ficha-prev-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800/30 text-slate-600 text-sm cursor-not-allowed"
            >
              <CaretLeft size={14} weight="bold" /> Anterior
            </span>
          )}
          {nextClient ? (
            <Link
              to={`/clientes/${nextClient.id}`}
              data-testid="ficha-next-btn"
              title={`Seguinte: ${nextClient.name}`}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800/60 text-slate-300 hover:bg-amber-500/15 hover:text-amber-300 transition-colors text-sm"
            >
              Seguinte <CaretRight size={14} weight="bold" />
            </Link>
          ) : (
            <span
              data-testid="ficha-next-btn"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-slate-800/30 text-slate-600 text-sm cursor-not-allowed"
            >
              Seguinte <CaretRight size={14} weight="bold" />
            </span>
          )}
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div className="flex items-center gap-4">
          {c.photo_data ? (
            <img src={c.photo_data} alt={c.name} data-testid="ficha-client-photo" className="w-16 h-16 rounded-full object-cover border-2 border-amber-400" />
          ) : (
            <div className="w-16 h-16 rounded-full bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-2xl">
              {c.name[0]?.toUpperCase()}
            </div>
          )}
          <div>
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-slate-500">
              Ficha do cliente
            </div>
            <div className="flex items-center gap-3 mt-1 flex-wrap">
              <h1 className="font-outfit text-3xl sm:text-4xl font-bold tracking-tight" data-testid="ficha-client-name">
                <span className="inline-flex items-center gap-2.5">
                  <QuotaBall client={c} size={13} />
                  {c.name}
                </span>
              </h1>
              {canEditAny && (
                <button
                  data-testid="ficha-edit-btn"
                  onClick={openEdit}
                  title="Editar ficha"
                  className="p-2 rounded-md bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 transition-colors"
                >
                  <PencilSimple size={16} weight="bold" />
                </button>
              )}
              {canEditAll && c.member_number && (
                <button
                  data-testid="ficha-photo-btn"
                  onClick={openProfileExtra}
                  title="Foto / Data nascimento"
                  className="p-2 rounded-md bg-pink-500/10 text-pink-300 hover:bg-pink-500/20 transition-colors"
                >
                  <Camera size={16} weight="duotone" />
                </button>
              )}
              {c.is_member ? (() => {
                const qs = c.quota_status || {};
                const st = qs.status || "pending";
                const cls = st === "paid"
                  ? "bg-green-500/15 text-green-300 border-green-500/30"
                  : st === "debt"
                  ? "bg-rose-500/15 text-rose-300 border-rose-500/30"
                  : "bg-amber-500/15 text-amber-300 border-amber-500/30";
                const label = st === "paid" ? "Cotas em dia" : st === "debt" ? "Em dívida" : "Por regularizar";
                const dot = st === "paid" ? "🟢" : st === "debt" ? "🔴" : "🟡";
                return (
                  <span data-testid="ficha-quota-badge" title={qs.detail || ""} className={`px-3 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${cls}`}>
                    <Medal size={14} weight={st === "paid" ? "fill" : "regular"} />
                    {dot} Sócio {c.member_number ? `nº ${c.member_number}` : ""} · {label}
                  </span>
                );
              })() : c.member_number ? (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1.5">
                  <Medal size={14} />
                  Sócio nº {c.member_number} · Por regularizar
                </span>
              ) : (
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-700/50 text-slate-300 border border-slate-600/30">
                  Não-sócio
                </span>
              )}
              {c.is_honorary && (
                <span
                  data-testid="ficha-honorary-badge"
                  title="Sócio Honorário — convidado automático para todos os eventos da ARDN"
                  className="px-3 py-1 rounded-full text-xs font-bold bg-gradient-to-r from-amber-500/20 to-yellow-500/10 text-amber-200 border border-amber-400/50 flex items-center gap-1.5"
                >
                  👔 Sócio Honorário
                </span>
              )}
              {(c.is_minor || c.family_head_client_id) && (
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold bg-sky-500/15 text-sky-300 border border-sky-500/30 flex items-center gap-1.5"
                  data-testid="ficha-minor-badge"
                  title="Menor tutelado: só pode pedir bebidas não alcoólicas, comida de cozinha, snacks e gomas/doces"
                >
                  <Users size={14} weight="duotone" />
                  Menor de idade · Tutela de sócio titular{c.family_head_name ? `: ${c.family_head_name}` : ""}
                </span>
              )}
              {c.direction_role && (
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center gap-1.5"
                  data-testid="ficha-direction-badge"
                >
                  <Crown size={14} weight="fill" /> Direção · {c.direction_role}
                </span>
              )}
              {c.ranking_badge && (
                <span
                  data-testid="ficha-ranking-badge"
                  title={`Distinção da Tabela de Feitos · ${c.ranking_badge.month_label}`}
                  className="px-3 py-1 rounded-full text-xs font-bold bg-amber-500/15 text-amber-200 border border-amber-500/40 flex items-center gap-1.5"
                >
                  {c.ranking_badge.label} · {c.ranking_badge.month_label}
                </span>
              )}
              {canEditAll && c.pin_visible && (
                <span
                  className="px-3 py-1 rounded-full text-xs font-bold bg-blue-500/15 text-blue-300 border border-blue-500/30 flex items-center gap-1.5"
                  data-testid="ficha-pin-badge"
                  title="PIN atual do portal do sócio"
                >
                  <Key size={14} weight="duotone" /> PIN do portal: {c.pin_visible}
                </span>
              )}
            </div>
            {c.is_member && c.quota_status?.detail && (
              <div
                data-testid="ficha-quota-detail"
                className={`text-xs mt-1.5 font-medium ${
                  c.quota_status.status === "paid" ? "text-emerald-300" : c.quota_status.status === "debt" ? "text-rose-300" : "text-amber-300"
                }`}
              >
                {c.quota_status.detail}
                {c.quota_status.amount_due > 0 && (
                  <span className="text-slate-400"> · a regularizar: {euro(c.quota_status.amount_due)}</span>
                )}
              </div>
            )}
            {c.is_honorary && (
              <div className="text-xs text-amber-300/80 mt-1" data-testid="ficha-honorary-note">
                👔 Convidado automático para todos os eventos da ARDN{c.honorary_annual_value ? ` · quota anual ${euro(c.honorary_annual_value)}` : ""}.
              </div>
            )}
            {c.socio_last_access && (
              <button
                type="button"
                data-testid="ficha-access-history-btn"
                onClick={() => setShowAccess(true)}
                className="text-xs text-slate-400 hover:text-amber-300 mt-1 flex items-center gap-1.5"
                title="Ver histórico de acessos à área de sócio"
              >
                <Clock size={13} weight="duotone" />
                Último acesso à app do sócio: {new Date(c.socio_last_access).toLocaleString("pt-PT")} · ver histórico
              </button>
            )}
            {(c.is_member || c.member_number) && (
              <button
                type="button"
                data-testid="ficha-presences-btn"
                onClick={openPresences}
                className="text-xs text-slate-400 hover:text-amber-300 mt-1 flex items-center gap-1.5"
                title="Presenças na sede (calendário e streak) tal como o sócio vê na app"
              >
                <CalendarBlank size={13} weight="duotone" />
                Presenças na sede · calendário e streak
              </button>
            )}
            {(c.is_member || c.member_number) && (
              <button
                type="button"
                data-testid="ficha-badges-btn"
                onClick={openBadges}
                className="text-xs text-slate-400 hover:text-amber-300 mt-1 flex items-center gap-1.5"
                title="Medalhas de conquistas desbloqueadas pelo sócio"
              >
                <Medal size={13} weight="duotone" />
                Conquistas · medalhas de perfil
              </button>
            )}
            {(c.direction_history || []).length > 0 && (
              <div className="text-xs text-slate-400 mt-1.5" data-testid="ficha-direction-history">
                Direção (mandatos anteriores):{" "}
                {(c.direction_history || []).map((h) => `${h.role || "—"} ${h.start_year || "?"}–${h.end_year || "presente"}`).join(" · ")}
              </div>
            )}
            {c.birthday && (
              <div className="text-xs text-slate-400 mt-1" data-testid="ficha-bday">
                Data de nascimento: <span className="text-slate-300 font-medium">{new Date(c.birthday).toLocaleDateString("pt-PT")}</span>
              </div>
            )}
            {(c.is_minor || c.family_head_client_id) && (
              <div className="text-xs text-slate-400 mt-1 flex items-center gap-1.5" data-testid="ficha-minor-tutela">
                <ShieldCheck size={13} weight="duotone" className="text-teal-400" />
                <span>
                  Tutela de sócio titular{c.family_head_name ? ` — ${c.family_head_name}${c.family_head_member_number ? ` (nº ${c.family_head_member_number})` : ""}` : ""} ·
                  Limites de consumo definidos pelo titular · Limite mensal:{" "}
                  <span className="text-slate-300 font-medium">{c.consumption_limit ? euro(c.consumption_limit) : "sem limite"}</span> ·
                  <span className="text-sky-300 font-medium"> só bebidas não alcoólicas, comida, snacks e gomas/doces</span>
                </span>
              </div>
            )}
            {(c.contact || c.email || c.morada) && (
              <div className="text-sm text-slate-400 mt-1 space-y-0.5" data-testid="client-links">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {c.contact && (
                    <a
                      href={`tel:${c.contact}`}
                      data-testid="client-phone-link"
                      className="inline-flex items-center gap-1.5 text-slate-300 hover:text-amber-400 underline-offset-2 hover:underline"
                    >
                      <Phone size={13} weight="duotone" /> {c.contact}
                    </a>
                  )}
                  {c.email && (
                    <a
                      href={`mailto:${c.email}`}
                      data-testid="client-email-link"
                      className="inline-flex items-center gap-1.5 text-slate-300 hover:text-amber-400 underline-offset-2 hover:underline"
                    >
                      <EnvelopeSimple size={13} weight="duotone" /> {c.email}
                    </a>
                  )}
                  {c.contact && (
                    <a
                      href={`https://wa.me/${(c.contact || "").replace(/\D/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      data-testid="client-wa-link"
                      className="inline-flex items-center gap-1.5 text-green-400 hover:text-green-300 underline-offset-2 hover:underline"
                    >
                      <WhatsappLogo size={13} weight="fill" /> WhatsApp
                    </a>
                  )}
                </div>
                {c.morada && (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.morada)}`}
                    target="_blank"
                    rel="noreferrer"
                    data-testid="client-morada-link"
                    className="inline-flex items-center gap-1.5 text-slate-500 hover:text-amber-400 underline-offset-2 hover:underline"
                  >
                    <MapPin size={13} weight="duotone" /> {c.morada}
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button
            data-testid="sell-from-ficha-btn"
            onClick={openSell}
            className="bg-green-600 hover:bg-green-500 text-white font-bold px-5 py-3 rounded-lg flex items-center gap-2"
          >
            <Storefront size={18} weight="duotone" /> Vender
          </button>
          <button
            data-testid="register-payment-btn"
            onClick={() => setShowPay(true)}
            disabled={debt <= 0}
            className="bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold px-5 py-3 rounded-lg flex items-center gap-2"
          >
            <CurrencyEur size={18} weight="bold" /> Registar pagamento
          </button>
          <button
            data-testid="print-report-btn"
            onClick={() => {
              const today = new Date().toISOString().slice(0, 10);
              const monthStart = today.slice(0, 7) + "-01";
              setReportRange({ from: monthStart, to: today });
              setShowReport(true);
            }}
            className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold px-4 py-3 rounded-lg flex items-center gap-2 border border-slate-700"
            title="Imprimir conta-corrente"
          >
            <Printer size={18} weight="duotone" /> Imprimir
          </button>
          {canDeleteClient && (
            <button
              data-testid="delete-client-btn"
              onClick={deleteClient}
              title="Eliminar cliente"
              className="p-3 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 transition-colors"
            >
              <Trash size={18} weight="bold" />
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className={`bg-gradient-to-br ${credit > 0 ? "from-emerald-500/10 to-emerald-500/5 border-emerald-500/20" : "from-amber-500/10 to-amber-500/5 border-amber-500/20"} border rounded-xl p-5`}>
          <div className={`text-[10px] font-bold uppercase tracking-[0.2em] ${credit > 0 ? "text-emerald-400/80" : "text-amber-500/80"}`}>
            {credit > 0 ? "Crédito a favor" : "A pagar"}
          </div>
          <div
            data-testid="ficha-debt"
            className={`mt-2 font-outfit text-3xl font-bold ${credit > 0 ? "text-emerald-300" : "text-amber-300"}`}
          >
            {euro(credit > 0 ? credit : debt)}
          </div>
          {credit <= 0 && debt > 0 && (
            <button
              data-testid="ficha-debt-detail-btn"
              onClick={() => setShowDebtDetail(true)}
              className="mt-3 w-full bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold py-2 rounded-lg text-xs"
            >
              Ver detalhe do que está a pagar
            </button>
          )}
          {credit > 0 && (
            <>
              <div data-testid="ficha-credit-badge" className="mt-1 text-[10px] text-emerald-400/80">Cliente tem saldo positivo</div>
              {canEditAll && (
                <button
                  data-testid="ficha-refund-credit-btn"
                  onClick={refundCredit}
                  className="mt-3 w-full bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 font-bold py-2 rounded-lg flex items-center justify-center gap-2 text-sm"
                >
                  <Coins size={15} weight="bold" /> Devolver dinheiro
                </button>
              )}
            </>
          )}
        </div>
        <div className="bg-slate-900/40 border border-slate-800 rounded-xl p-5">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
            Total consumido
          </div>
          <div className="mt-2 font-outfit text-3xl font-bold text-slate-200">
            {euro(c.total_spent || 0)}
          </div>
        </div>
        <div className="bg-gradient-to-br from-green-600/10 to-green-600/5 border border-green-500/20 rounded-xl p-5">
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-green-400/80 flex items-center gap-1.5 justify-between">
            <span className="flex items-center gap-1.5"><Star size={11} weight="fill" /> Pontos</span>
            <button
              data-testid="ficha-points-history-btn"
              onClick={() => setShowPointsHistory(true)}
              title="Ver extracto de pontos"
              className="text-[10px] text-green-300 hover:text-green-200 font-bold"
            >Extracto ›</button>
          </div>
          <div data-testid="ficha-points" className="mt-2 font-outfit text-3xl font-bold text-green-300">
            {c.points || 0}
          </div>
          <div className="text-[10px] text-slate-500 mt-1">
            {c.is_member && c.quota_status?.status === "debt"
              ? "Sem acumulação de pontos até regularizar"
              : c.is_member && c.quota_status?.status === "paid"
              ? (c.is_honorary ? "1,2 pts por cada 5 € (honorário)" : "1 pt cada 5€")
              : "1 pt cada 10€"}
          </div>
        </div>
        <Link
          to={`/historico?tab=sales&client_id=${id}&preset=all`}
          data-testid="ficha-sales-link"
          title="Ver detalhe de todas as vendas deste cliente"
          className="bg-slate-900/40 border border-slate-800 hover:border-amber-500/40 rounded-xl p-5 block transition-colors"
        >
          <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 flex items-center justify-between">
            <span>Vendas</span>
            <span className="text-amber-400/80 text-[10px]">Detalhe ›</span>
          </div>
          <div className="mt-2 font-outfit text-3xl font-bold text-slate-200">
            {sales.length}
          </div>
        </Link>
      </div>

      {/* Consumption breakdown */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8" data-testid="consumption-breakdown">
        <BreakdownCard label="Consumo hoje" value={euro((data.consumption || {}).day || 0)} />
        <BreakdownCard label="Esta semana" value={euro((data.consumption || {}).week || 0)} />
        <BreakdownCard label="Este mês" value={euro((data.consumption || {}).month || 0)} />
        <BreakdownCard label="Este ano" value={euro((data.consumption || {}).year || 0)} highlight />
      </div>

      {/* Cotas mensais — apenas sócios */}
      {/* Cotas mensais — sócios (mesmo sem member_number) */}
      {c.is_member && quotas && (
        <div className="bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6 mb-8" data-testid="quotas-section">
          <div className="flex items-center gap-2 mb-4">
            <CalendarBlank size={20} weight="duotone" className="text-amber-400" />
            <h3 className="font-outfit text-xl font-semibold">Cotas mensais</h3>
            <select
              data-testid="quotas-year"
              value={quotaYear}
              onChange={(e) => setQuotaYear(Number(e.target.value))}
              className="ml-auto bg-slate-950 border border-slate-800 rounded-lg px-2 py-1 text-sm"
            >
              {[0, -1, -2].map((delta) => {
                const y = new Date().getFullYear() + delta;
                return <option key={y} value={y}>{y}</option>;
              })}
            </select>
          </div>
          {(() => {
            const paid = quotas.quotas.filter((q) => q.status === "paid").length;
            const total = quotas.quotas.length;
            const pct = Math.round((paid / total) * 100);
            return (
              <div className="mb-4">
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-400">{paid}/{total} meses pagos em {quotaYear}</span>
                  <span className={paid === total ? "text-emerald-400 font-bold" : "text-amber-300 font-bold"} data-testid="quotas-pct">{pct}%</span>
                </div>
                <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div className={`h-full ${paid === total ? "bg-emerald-500" : "bg-amber-500"}`} style={{ width: `${pct}%` }} />
                </div>
                {paid === total && (
                  <div data-testid="quotas-up-to-date" className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-3 py-1">
                    <Check size={12} weight="bold" /> Cotas {quotaYear} em dia
                  </div>
                )}
              </div>
            );
          })()}
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2 mb-4">
            {quotas.quotas.map((q) => {
              const paid = q.status === "paid";
              const billed = q.status === "billed";
              const selected = !!quotaSelection[q.month];
              return (
                <button
                  key={q.month}
                  type="button"
                  disabled={!canLaunchQuotas}
                  data-testid={`quota-${q.month}`}
                  title={billed ? "Lançada na conta corrente — podes selecionar para extornar" : paid ? "Paga — podes selecionar para extornar" : undefined}
                  onClick={() => setQuotaSelection({ ...quotaSelection, [q.month]: !selected })}
                  className={`px-2 py-2 rounded-lg text-xs font-medium border transition-colors text-left ${
                    paid
                      ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:border-emerald-400/60"
                      : billed
                      ? "bg-sky-500/10 text-sky-300 border-sky-500/30 hover:border-sky-400/60"
                      : selected
                      ? "bg-amber-500/25 text-amber-200 border-amber-500/60"
                      : "bg-slate-950 text-slate-300 border-slate-800 hover:border-amber-500/40"
                  } ${selected && (paid || billed) ? "ring-2 ring-amber-400/70" : ""}`}
                >
                  <div className="text-[10px] uppercase font-bold tracking-wider opacity-70">{q.label}</div>
                  <div className="mt-0.5 flex items-center justify-between">
                    <span className="text-[11px]">{euro(q.amount)}</span>
                    {paid ? <Check size={12} weight="bold" /> : billed ? <span className="text-[9px] font-bold text-sky-400">na conta</span> : null}
                  </div>
                </button>
              );
            })}
          </div>
          {canLaunchQuotas && (() => {
            const selMonths = Object.entries(quotaSelection).filter(([, v]) => v).map(([m]) => Number(m));
            const byMonth = Object.fromEntries(quotas.quotas.map((q) => [q.month, q]));
            const billable = selMonths.filter((m) => (byMonth[m]?.status || "open") === "open");
            const reversible = selMonths.filter((m) => byMonth[m] && (byMonth[m].status === "paid" || byMonth[m].status === "billed"));
            return (
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-xs text-slate-400">
                  {selMonths.length > 0
                    ? `${selMonths.length} mês(es) selecionados · ${euro(selMonths.length * (quotas.quotas[0]?.amount || 0))}`
                    : "Seleciona meses por pagar"}
                </span>
                <div className="flex items-center gap-2">
                  {canEditAll && reversible.length > 0 && (
                    <button
                      type="button"
                      data-testid="quotas-reverse-btn"
                      onClick={reverseQuotaPayment}
                      title="Extorna cotas pagas (crédito) e deslança cotas na conta corrente"
                      className="px-4 py-2 rounded-lg bg-rose-500/15 text-rose-300 border border-rose-500/40 hover:bg-rose-500/25 font-bold text-sm"
                    >Extornar {reversible.length} cota(s)</button>
                  )}
                  <button
                    type="button"
                    data-testid="quotas-pay-btn"
                    onClick={submitQuotaPayment}
                    disabled={billable.length === 0}
                    className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold text-sm"
                  >Lançar na conta corrente</button>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Sales history */}
        <div className="lg:col-span-3 bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-5">
            <ShoppingBag size={20} weight="duotone" className="text-amber-500" />
            <h3 className="font-outfit text-xl font-semibold">Consumo</h3>
          </div>
          <div className="inline-flex rounded-lg border border-slate-800 bg-slate-950/60 p-1 mb-3 flex-wrap" data-testid="ficha-time-filter">
            {[
              { v: "today", l: "Hoje" },
              { v: "week", l: "Semana" },
              { v: "month", l: "Mês" },
              { v: "year", l: "Ano" },
              { v: "all", l: "Sempre" },
            ].map((opt) => (
              <button
                key={opt.v}
                data-testid={`ficha-filter-${opt.v}`}
                onClick={() => setTimeFilter(opt.v)}
                className={`px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider ${timeFilter === opt.v ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white"}`}
              >{opt.l}</button>
            ))}
          </div>
          {filteredSales.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">Sem consumos.</div>
          ) : (
            <ul className="space-y-3" data-testid="sales-list">
              {filteredSales.map((s) => {
                const status = paidStatus[s.id] || "open";
                const statusBadge = status === "paid"
                  ? { cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30", text: "Pago" }
                  : status === "partial"
                  ? { cls: "bg-amber-500/15 text-amber-300 border-amber-500/30", text: "Parcial" }
                  : { cls: "bg-rose-500/15 text-rose-300 border-rose-500/30", text: "Em dívida" };
                return (
                <li
                  key={s.id}
                  data-testid={`sale-${s.id}`}
                  data-status={status}
                  className="bg-slate-950/60 border border-slate-800 rounded-lg p-4"
                >
                  <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-slate-500">
                        {new Date(s.created_at).toLocaleString("pt-PT")}
                      </span>
                      <span
                        data-testid={`sale-status-${s.id}`}
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusBadge.cls}`}
                      >
                        {statusBadge.text}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      {s.points_earned > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-green-500/15 text-green-300 border border-green-500/30 flex items-center gap-1">
                          <Star size={10} weight="fill" /> +{s.points_earned} pts
                        </span>
                      )}
                      <span className="font-outfit text-lg font-bold text-amber-400">
                        {euro(s.total)}
                      </span>
                      {status !== "paid" && (
                        <button
                          data-testid={`pay-sale-btn-${s.id}`}
                          onClick={() => {
                            const items = {};
                            (s.items || []).filter((it) => !it.is_house_account).forEach((it) => {
                              items[`${s.id}||${it.product_name}`] = { pay: it.quantity, offer: 0 };
                            });
                            const amt = (s.items || []).filter((it) => !it.is_house_account).reduce((a, it) => a + (it.unit_price || 0) * it.quantity, 0);
                            setPayPrefill({ items, form: { amount: amt.toFixed(2), points_used: 0, note: `Venda #${s.tx_number || ""}`.trim(), keep_change_as_credit: false, tip: 0, tip_change: false } });
                            setShowPay(true);
                          }}
                          title="Registar pagamento desta venda"
                          className="px-2 py-1 rounded-md text-[10px] font-bold bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 border border-amber-500/30"
                        >
                          💰 Pagar
                        </button>
                      )}
                      <button
                        data-testid={`print-sale-${s.id}`}
                        onClick={() => printTransaction(s)}
                        title={`Imprimir transação Nº ${s.tx_number || "?"}`}
                        className="p-1.5 rounded-md bg-slate-800 text-slate-300 hover:text-amber-400"
                      >
                        <Printer size={12} weight="duotone" />
                      </button>
                      {canEditSale && (
                        <button
                          data-testid={`edit-sale-${s.id}`}
                          onClick={() => openEditSale(s)}
                          title="Editar itens / transferir cliente"
                          className="p-1.5 rounded-md bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
                        >
                          <PencilSimple size={12} weight="bold" />
                        </button>
                      )}
                      {canCancelSale && (
                        <button
                          data-testid={`cancel-sale-${s.id}`}
                          onClick={() => cancelSale(s)}
                          title="Cancelar venda (repõe stock)"
                          className="p-1.5 rounded-md bg-rose-500/10 text-rose-400 hover:bg-rose-500/20"
                        >
                          <Trash size={12} weight="bold" />
                        </button>
                      )}
                    </div>
                  </div>
                  <ul className="text-sm text-slate-300 space-y-1">
                    {s.items.map((it, i) => (
                      <li key={i} className="flex items-center justify-between">
                        <span>
                          <span className="text-slate-500">{it.quantity}×</span> {it.product_name}
                        </span>
                        <span className="text-slate-500">{euro(it.subtotal)}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 pt-2 border-t border-slate-800/60 flex items-center justify-between text-[10px] text-slate-500">
                    <span data-testid={`sale-by-${s.id}`}>Registado por <strong className="text-slate-400">{s.user_email || "—"}</strong></span>
                    {s.edited_at && (
                      <span title={`Editado em ${new Date(s.edited_at).toLocaleString("pt-PT")} por ${s.edited_by}`}>
                        ✎ editado {new Date(s.edited_at).toLocaleDateString("pt-PT")}
                      </span>
                    )}
                  </div>
                </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Activity */}
        <div className="lg:col-span-2 bg-slate-900/40 backdrop-blur-xl border border-slate-800 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-5">
            <Receipt size={20} weight="duotone" className="text-amber-500" />
            <h3 className="font-outfit text-xl font-semibold">Histórico</h3>
          </div>
          {events.length === 0 ? (
            <div className="text-sm text-slate-500 py-8 text-center">Sem atividade.</div>
          ) : (
            <ul className="space-y-2 max-h-[420px] overflow-y-auto">
              {events.map((ev, i) => (
                <li
                  key={i}
                  data-testid={ev.type === "payment" ? `event-payment-${ev.id}` : `event-sale-${ev.id}`}
                  onClick={() => ev.type === "payment" && canEditAll && openEditPay(ev)}
                  className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg border transition-colors ${
                    ev.type === "sale"
                      ? "bg-rose-500/5 border-rose-500/10"
                      : `bg-emerald-500/5 border-emerald-500/10 ${canEditAll ? "cursor-pointer hover:bg-emerald-500/10" : ""}`
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-500">
                      {new Date(ev.date).toLocaleString("pt-PT")}
                    </div>
                    <div className="text-sm font-medium text-slate-200">
                      {ev.type === "sale" ? "Venda" : "Pagamento"}
                      {ev.type === "sale" && ev.house_offer && (
                        <span data-testid={`sale-house-${ev.id}`} className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-bold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30 align-middle">★ Oferta da Casa</span>
                      )}
                      {ev.type === "payment" && ev.note ? (
                        <span className="text-xs text-slate-500 ml-2">· {ev.note}</span>
                      ) : null}
                    </div>
                    {ev.user_email && (
                      <div className="text-[10px] text-slate-500 mt-0.5">por {ev.user_email}</div>
                    )}
                  </div>
                  <div className={`font-bold flex items-center gap-2 ${ev.type === "sale" ? "text-rose-400" : "text-emerald-400"}`}>
                    <span>
                      {ev.type === "sale" ? "+" : "-"}
                      {euro(ev.type === "sale" ? ev.total : (ev.total_credited || ev.amount))}
                    </span>
                    {ev.tip > 0 && (
                      <span className="text-[9px] text-fuchsia-400 font-mono" title="Gratificação">+{euro(ev.tip)} gorj.</span>
                    )}
                    {ev.tx_number && (
                      <Link
                        to={`/transacoes/${ev.tx_number}`}
                        onClick={(e) => e.stopPropagation()}
                        className="text-[9px] text-slate-500 hover:text-amber-400 font-mono underline-offset-2 hover:underline"
                        title="Consultar transação"
                      >#{ev.tx_number}</Link>
                    )}
                    <button
                      data-testid={`print-event-${ev.id}`}
                      onClick={(e) => { e.stopPropagation(); setSecondCopyTx(ev); }}
                      title="Imprimir 2ª via"
                      className="text-slate-500 hover:text-amber-400"
                    >
                      <Printer size={12} weight="duotone" />
                    </button>
                    {ev.type === "payment" && canReversePayment(ev) && (
                      <button
                        data-testid={`reverse-event-${ev.id}`}
                        onClick={(e) => { e.stopPropagation(); reversePayment(ev); }}
                        title="Estornar pagamento"
                        className="text-slate-500 hover:text-rose-400"
                      >
                        <Trash size={12} weight="duotone" />
                      </button>
                    )}
                    {ev.type === "payment" && canEditAll && (
                      <PencilSimple size={12} weight="bold" className="text-emerald-400/60" />
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {showPay && (
        <PaymentModal
          client={c}
          debt={debt}
          unpaidSales={unpaidSales}
          prefill={payPrefill}
          canEditSale={canEditSale}
          canCancelSale={canCancelSale}
          onEditSale={(sale) => { setShowPay(false); setPayPrefill(null); openEditSale(sale); }}
          onCancelSale={cancelSale}
          onClose={() => { setShowPay(false); setPayPrefill(null); }}
          onDone={(payment) => { setShowPay(false); setPayPrefill(null); load(); setNotifyPayment(payment); }}
        />
      )}

      {notifyPayment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setNotifyPayment(null)}
          data-testid="notify-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-amber-400/80">
              Pagamento confirmado
            </div>
            <h3 className="font-outfit text-2xl font-semibold mt-1 mb-1">
              Enviar recibo?
            </h3>
            <p className="text-sm text-slate-400 mb-5">
              {euro(notifyPayment.amount)} de {c.name}. Pontos atuais: {c.points || 0}.
            </p>
            <div className="space-y-2">
              <button
                data-testid="notify-whatsapp-btn"
                onClick={() => sendNotification("whatsapp")}
                disabled={!c.contact}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-green-600/10 border border-green-500/30 text-green-300 hover:bg-green-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="flex items-center gap-3 font-medium">
                  <WhatsappLogo size={20} weight="fill" /> Enviar por WhatsApp
                </span>
                <span className="text-xs text-slate-400">{c.contact || "sem contacto"}</span>
              </button>
              <button
                data-testid="notify-sms-btn"
                onClick={() => sendNotification("sms")}
                disabled={!c.contact}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-sky-600/10 border border-sky-500/30 text-sky-300 hover:bg-sky-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="flex items-center gap-3 font-medium">
                  <ChatCircleText size={20} weight="duotone" /> Enviar SMS
                </span>
                <span className="text-xs text-slate-400">{c.contact || "sem contacto"}</span>
              </button>
              <button
                data-testid="notify-email-btn"
                onClick={() => sendNotification("email")}
                disabled={!c.email}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <span className="flex items-center gap-3 font-medium">
                  <EnvelopeSimple size={20} weight="duotone" /> Enviar Email
                </span>
                <span className="text-xs text-slate-400">{c.email || "sem email"}</span>
              </button>
              <button
                data-testid="notify-print-btn"
                onClick={printReceipt}
                className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-slate-700/30 border border-slate-600/40 text-slate-100 hover:bg-slate-700/50 transition-colors"
              >
                <span className="flex items-center gap-3 font-medium">
                  <Printer size={20} weight="duotone" /> Emitir recibo (imprimir)
                </span>
                <span className="text-xs text-slate-400">Talão A6</span>
              </button>
            </div>
            <button
              onClick={() => setNotifyPayment(null)}
              data-testid="notify-skip-btn"
              className="w-full mt-4 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
            >
              Saltar
            </button>
          </div>
        </div>
      )}

      {showEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto"
          onClick={() => setShowEdit(false)}
          data-testid="ficha-edit-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-6 my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="font-outfit text-xl font-semibold mb-5">Editar ficha</h3>
            <form onSubmit={submitEdit} className="space-y-4">
              {(canEditAll || !c.is_member) && (
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Nome *</label>
                  <input
                    data-testid="edit-name-input"
                    required
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
              )}
              {!canEditAll && c.is_member && (
                <p className="text-[11px] text-amber-400/80 bg-amber-500/5 border border-amber-500/20 rounded-lg px-3 py-2">
                  Nome de sócio só pode ser alterado por administrador ou tesoureiro.
                </p>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Telemóvel</label>
                  <input
                    data-testid="edit-contact-input"
                    value={editForm.contact}
                    onChange={(e) => setEditForm({ ...editForm, contact: e.target.value })}
                    className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Email</label>
                  <input
                    data-testid="edit-email-input"
                    type="email"
                    value={editForm.email}
                    onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
                    className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                  />
                </div>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Morada</label>
                <input
                  data-testid="edit-morada-input"
                  value={editForm.morada}
                  onChange={(e) => setEditForm({ ...editForm, morada: e.target.value })}
                  className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
              {canEditAll && (
                <>
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Nota</label>
                    <input
                      value={editForm.note}
                      onChange={(e) => setEditForm({ ...editForm, note: e.target.value })}
                      className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Nº de Sócio</label>
                      <input
                        data-testid="edit-member-number-input"
                        value={editForm.member_number}
                        onChange={(e) => setEditForm({ ...editForm, member_number: e.target.value })}
                        className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                      />
                    </div>
                    <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-green-600/40">
                      <input
                        data-testid="edit-is-member-toggle"
                        type="checkbox"
                        checked={editForm.is_member}
                        onChange={(e) => setEditForm({ ...editForm, is_member: e.target.checked })}
                        className="w-4 h-4 accent-green-500"
                      />
                      <span className="text-xs font-medium text-slate-200">Pagamento de Quotas</span>
                    </label>
                  </div>
                  <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-amber-500/40">
                    <input
                      data-testid="edit-is-honorary-toggle"
                      type="checkbox"
                      checked={editForm.is_honorary}
                      onChange={(e) => setEditForm({ ...editForm, is_honorary: e.target.checked })}
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span className="text-xs font-medium text-slate-200">
                      👔 Sócio Honorário
                      <span className="block text-[10px] text-slate-500 font-normal">
                        Convidado automático para todos os eventos · quota anual mínima de 20 €
                      </span>
                    </span>
                  </label>
                  <label className="flex items-center gap-2 px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-800 cursor-pointer hover:border-amber-500/40">
                    <input
                      data-testid="edit-orders-unblocked-toggle"
                      type="checkbox"
                      checked={editForm.orders_unblocked}
                      onChange={(e) => setEditForm({ ...editForm, orders_unblocked: e.target.checked })}
                      className="w-4 h-4 accent-amber-500"
                    />
                    <span className="text-xs font-medium text-slate-200">
                      Desbloquear pedidos na app do sócio
                      <span className="block text-[10px] text-slate-500 font-normal">
                        Marcar depois de 3 rejeições para voltar a permitir pedidos
                      </span>
                    </span>
                  </label>
                  <div>
                    <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                      PIN do portal de sócio (deixar vazio = não alterar)
                    </label>
                    <input
                      data-testid="edit-pin-input"
                      type="password"
                      value={editForm.pin}
                      onChange={(e) => setEditForm({ ...editForm, pin: e.target.value })}
                      placeholder="Definir/alterar PIN para o sócio aceder ao portal"
                      className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50 tracking-widest"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Permite ao sócio fazer login em <code className="text-amber-400">/socio/login</code> com o nº de sócio e PIN.
                    </p>
                  </div>
                  {/* Tutela de menor: criar/alterar/remover (sócio titular como guardião) */}
                  {(user?.role === "admin" || user?.role === "tesoureiro") && (
                    <div className="border-t border-slate-800 pt-4 space-y-3">
                      <label className="flex items-center gap-2 cursor-pointer w-fit">
                        <input
                          data-testid="edit-is-minor-toggle"
                          type="checkbox"
                          checked={editForm.is_minor}
                          onChange={(e) => setEditForm({ ...editForm, is_minor: e.target.checked })}
                          className="w-4 h-4 accent-sky-500"
                        />
                        <span className="text-xs font-medium text-slate-200">Menor de idade (tutelado)</span>
                      </label>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                          Tutela — sócio titular responsável (vazio = sem tutela)
                        </label>
                        <select
                          data-testid="edit-family-head-select"
                          value={editForm.family_head_client_id}
                          onChange={(e) => setEditForm({ ...editForm, family_head_client_id: e.target.value })}
                          className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                        >
                          <option value="">— Sem tutela —</option>
                          {titulares.map((t) => (
                            <option key={t.id} value={t.id}>{t.name}{t.member_number ? ` · nº ${t.member_number}` : ""}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                          Limite de consumo mensal do menor (€ · vazio = sem limite)
                        </label>
                        <input
                          data-testid="edit-consumption-limit-input"
                          type="number" min="0" step="0.5"
                          value={editForm.consumption_limit}
                          onChange={(e) => setEditForm({ ...editForm, consumption_limit: e.target.value })}
                          placeholder="Ex.: 15"
                          className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                        />
                      </div>
                    </div>
                  )}
                  {/* Direção: cargo atual + mandatos anteriores */}
                  <div className="border-t border-slate-800 pt-4">
                    <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                      Cargo na direção (vazio = não pertence)
                    </label>
                    <input
                      data-testid="edit-direction-role-input"
                      value={editForm.direction_role}
                      onChange={(e) => setEditForm({ ...editForm, direction_role: e.target.value })}
                      placeholder='Ex.: "Presidente da Direção", "Tesoureiro"'
                      className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                    />
                    <div className="mt-3">
                      <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">
                        Mandatos anteriores (direção)
                      </label>
                      {(editForm.direction_history || []).map((h, i) => (
                        <div key={i} className="mt-1.5 flex gap-2 items-center">
                          <input
                            placeholder="Cargo"
                            value={h.role}
                            onChange={(e) => setEditForm({ ...editForm, direction_history: editForm.direction_history.map((x, j) => (j === i ? { ...x, role: e.target.value } : x)) })}
                            className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                          />
                          <input
                            placeholder="Início" inputMode="numeric" maxLength={4}
                            value={h.start_year}
                            onChange={(e) => setEditForm({ ...editForm, direction_history: editForm.direction_history.map((x, j) => (j === i ? { ...x, start_year: e.target.value } : x)) })}
                            className="w-20 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                          />
                          <span className="text-slate-600 text-xs">–</span>
                          <input
                            placeholder="Fim" inputMode="numeric" maxLength={4}
                            value={h.end_year}
                            onChange={(e) => setEditForm({ ...editForm, direction_history: editForm.direction_history.map((x, j) => (j === i ? { ...x, end_year: e.target.value } : x)) })}
                            className="w-20 bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                          />
                          <button
                            type="button"
                            onClick={() => setEditForm({ ...editForm, direction_history: editForm.direction_history.filter((_, j) => j !== i) })}
                            className="p-2 rounded-md text-rose-400 hover:bg-rose-500/10"
                            title="Remover mandato"
                          >
                            <XIcon size={14} weight="bold" />
                          </button>
                        </div>
                      ))}
                      <button
                        data-testid="edit-direction-history-add"
                        type="button"
                        onClick={() => setEditForm({ ...editForm, direction_history: [...(editForm.direction_history || []), { role: "", start_year: "", end_year: "" }] })}
                        className="mt-2 px-2.5 py-1.5 rounded-md text-xs font-medium bg-amber-500/10 text-amber-400 hover:bg-amber-500/20 flex items-center gap-1"
                      >
                        <Plus size={12} weight="bold" /> Adicionar mandato
                      </button>
                    </div>
                  </div>
                </>
              )}
              {!canEditAll && (
                <p className="text-[11px] text-slate-500">
                  Como funcionário só podes editar telemóvel, email e morada.
                </p>
              )}
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEdit(false)}
                  className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium flex items-center justify-center gap-2"
                >
                  <XIcon size={16} /> Cancelar
                </button>
                <button
                  data-testid="edit-submit-btn"
                  type="submit"
                  className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center justify-center gap-2"
                >
                  <Check size={16} weight="bold" /> Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showSell && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowSell(false)}
          data-testid="sell-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-3xl p-6 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 mb-3">
              <Storefront size={22} weight="duotone" className="text-green-400" />
              <h3 className="font-outfit text-xl font-semibold">Vender a {c.name}</h3>
            </div>
            <div className="relative mb-3">
              <MagnifyingGlass size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" />
              <input
                value={sellSearch}
                onChange={(e) => setSellSearch(e.target.value)}
                placeholder="Procurar produto..."
                className="w-full bg-slate-950 border border-slate-800 rounded-lg pl-11 pr-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 overflow-y-auto flex-1 -mx-2 px-2 pb-2">
              {products
                .filter((p) => !sellSearch || p.name.toLowerCase().includes(sellSearch.toLowerCase()))
                .map((p) => {
                  const inCart = cart[p.id] || 0;
                  const out = p.quantity <= 0;
                  return (
                    <button
                      key={p.id}
                      data-testid={`sell-product-${p.id}`}
                      disabled={out}
                      onClick={() => sellAddItem(p)}
                      className="text-left bg-slate-950 border border-slate-800 hover:border-amber-500/40 rounded-lg p-3 disabled:opacity-50 disabled:cursor-not-allowed transition-all relative"
                    >
                      {inCart > 0 && (
                        <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-500 text-slate-950 text-xs font-bold flex items-center justify-center">{inCart}</span>
                      )}
                      <div className="font-medium text-slate-100 text-sm truncate">{p.name}</div>
                      <div className="flex items-center justify-between mt-1.5">
                        <span className="text-amber-400 font-bold text-sm">{euro(p.price)}</span>
                        <span className="text-[10px] text-slate-500">{p.quantity} un.</span>
                      </div>
                    </button>
                  );
                })}
            </div>

            {Object.keys(cart).length > 0 && (
              <div className="mt-4 pt-4 border-t border-slate-800 space-y-2">
                <div className="max-h-32 overflow-y-auto space-y-1">
                  {Object.entries(cart).map(([pid, qty]) => {
                    const p = products.find((x) => x.id === pid);
                    if (!p) return null;
                    return (
                      <div key={pid} className="flex items-center gap-2 text-sm bg-slate-950 border border-slate-800 rounded px-3 py-1.5">
                        <span className="flex-1 truncate">{p.name}</span>
                        <button onClick={() => sellDecItem(pid)} className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-center"><Minus size={11} /></button>
                        <span className="w-6 text-center text-xs font-bold">{qty}</span>
                        <button onClick={() => sellAddItem(p)} className="w-6 h-6 rounded bg-slate-800 hover:bg-slate-700 flex items-center justify-center"><Plus size={11} /></button>
                        <span className="w-16 text-right text-xs text-slate-400">{euro(p.price * qty)}</span>
                        <button onClick={() => sellRemoveItem(pid)} className="text-rose-400 hover:text-rose-300"><Trash size={12} /></button>
                      </div>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-xs uppercase tracking-widest text-slate-500 font-bold">Total</span>
                  <span data-testid="sell-total" className="font-outfit text-3xl font-bold text-amber-300">{euro(sellTotal)}</span>
                </div>
              </div>
            )}

            <div className="flex gap-2 mt-4">
              <button type="button" onClick={() => setShowSell(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Cancelar</button>
              <button data-testid="sell-submit-btn" disabled={!Object.keys(cart).length} onClick={submitSale} className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold">
                Registar venda
              </button>
            </div>
          </div>
        </div>
      )}

      {editPay && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setEditPay(null)}
          data-testid="edit-payment-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400/80">Caixa do bar</div>
            <h3 className="font-outfit text-xl font-semibold mb-1 mt-1">Editar pagamento</h3>
            <p className="text-xs text-slate-500 mb-5">
              {new Date(editPay.created_at).toLocaleString("pt-PT")}
              {editPay.points_used ? ` · ${editPay.points_used} pts descontados` : ""}
            </p>
            <form onSubmit={submitEditPay} className="space-y-4">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Valor em numerário €</label>
                <input
                  data-testid="edit-payment-amount-input"
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={editPayForm.amount}
                  onChange={(e) => setEditPayForm({ ...editPayForm, amount: e.target.value })}
                  className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white text-lg font-bold focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
                <p className="text-[11px] text-slate-500 mt-1">Descrição do pagamento — usa a nota para indicar a que itens / vendas se refere.</p>
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Nota / Descrição</label>
                <input
                  data-testid="edit-payment-note-input"
                  value={editPayForm.note}
                  onChange={(e) => setEditPayForm({ ...editPayForm, note: e.target.value })}
                  placeholder="Ex: refere-se aos consumos de 12/02..."
                  className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  data-testid="delete-payment-btn"
                  onClick={() => deletePayment(editPay)}
                  className="px-4 py-2.5 rounded-lg bg-rose-500/10 text-rose-400 hover:bg-rose-500/20 font-medium flex items-center gap-2"
                >
                  <Trash size={16} weight="bold" /> Eliminar
                </button>
                <button type="button" onClick={() => setEditPay(null)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Cancelar</button>
                <button data-testid="edit-payment-submit-btn" type="submit" className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold">
                  Guardar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showReport && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setShowReport(false)}
          data-testid="report-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400/80">Contabilidade</div>
            <h3 className="font-outfit text-xl font-semibold mb-5 mt-1">Imprimir conta-corrente</h3>
            <div className="grid grid-cols-2 gap-3 mb-4">
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">De</label>
                <input
                  data-testid="report-from-input"
                  type="date"
                  value={reportRange.from}
                  onChange={(e) => setReportRange({ ...reportRange, from: e.target.value })}
                  className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Até</label>
                <input
                  data-testid="report-to-input"
                  type="date"
                  value={reportRange.to}
                  onChange={(e) => setReportRange({ ...reportRange, to: e.target.value })}
                  className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2.5 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 mb-4">
              <button
                type="button"
                data-testid="report-preset-month"
                onClick={() => {
                  const t = new Date().toISOString().slice(0, 10);
                  setReportRange({ from: t.slice(0, 7) + "-01", to: t });
                }}
                className="text-xs px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700"
              >
                Este mês
              </button>
              <button
                type="button"
                data-testid="report-preset-year"
                onClick={() => {
                  const t = new Date().toISOString().slice(0, 10);
                  setReportRange({ from: t.slice(0, 4) + "-01-01", to: t });
                }}
                className="text-xs px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700"
              >
                Este ano
              </button>
              <button
                type="button"
                data-testid="report-preset-all"
                onClick={() => setReportRange({ from: "", to: "" })}
                className="text-xs px-2 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700"
              >
                Sempre
              </button>
            </div>
            <div className="flex gap-2 pt-2">
              <button type="button" onClick={() => setShowReport(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Cancelar</button>
              <button data-testid="report-print-btn" onClick={printReport} className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center justify-center gap-2">
                <Printer size={16} weight="bold" /> Imprimir
              </button>
            </div>
          </div>
        </div>
      )}
      {editSale && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4"
          onClick={() => setEditSale(null)}
          data-testid="edit-sale-modal"
        >
          <div
            className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-3xl p-6 max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[10px] font-bold uppercase tracking-[0.25em] text-amber-400/80">Editar venda</div>
            <h3 className="font-outfit text-xl font-semibold mb-1 mt-1">Itens / transferir cliente</h3>
            <p className="text-[11px] text-slate-500 mb-4">
              Registo original: {new Date(editSale.created_at).toLocaleString("pt-PT")} · por {editSale.user_email || "—"}
              {user?.role === "funcionario" && (
                <span className="text-amber-400 ml-2">
                  ⚠ {esServedBySelf
                    ? "até 24h após o registo"
                    : esPaid
                    ? "venda já paga — só quem a serviu pode editar"
                    : esCanRemove
                    ? "venda por pagar · até 5 min pode excluir itens"
                    : "já passaram 5 min — só pode acrescentar itens ou transferir"}
                </span>
              )}
            </p>
            {!esCanEdit && (
              <p className="text-[11px] text-rose-300 mb-3" data-testid="edit-sale-blocked">
                Não tem permissão para editar esta venda. Contacte a administração.
              </p>
            )}

            {/* Selector de cliente */}
            <div className="mb-4">
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Cliente</label>
              <input
                value={editSaleSearch}
                onChange={(e) => setEditSaleSearch(e.target.value)}
                placeholder="Procurar para transferir..."
                className="mt-1.5 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
              />
              <select
                data-testid="edit-sale-client-select"
                value={editSaleClient}
                onChange={(e) => setEditSaleClient(e.target.value)}
                className="mt-2 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-2 focus:ring-amber-500/50"
                size={4}
              >
                {allClients
                  .filter((cl) => !editSaleSearch || cl.name.toLowerCase().includes(editSaleSearch.toLowerCase()) || (cl.member_number || "").includes(editSaleSearch))
                  .slice(0, 80)
                  .map((cl) => (
                    <option key={cl.id} value={cl.id}>
                      {cl.name}{cl.member_number ? ` · nº ${cl.member_number}` : ""}{cl.is_member ? " · Sócio" : ""}
                    </option>
                  ))}
              </select>
              {editSaleClient !== editSale.client_id && (
                <p className="text-[11px] text-amber-300 mt-1">
                  ⚠ Esta venda será transferida para outro cliente. A dívida e os pontos serão movidos.
                </p>
              )}
            </div>

            {/* Itens */}
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 mb-2">Itens</div>
            <div className="overflow-y-auto flex-1 space-y-1.5 pr-1 border-t border-b border-slate-800/50 py-3">
              {Object.entries(editSaleItems).filter(([,q]) => q > 0).length === 0 && (
                <div className="text-xs text-slate-500 text-center py-3">Sem itens. Adicione pelo menos um abaixo.</div>
              )}
              {Object.entries(editSaleItems).filter(([,q]) => q > 0).map(([pid, qty]) => {
                const p = products.find((x) => x.id === pid) || { name: "(produto removido)", price: 0 };
                return (
                  <div key={pid} data-testid={`edit-sale-item-${pid}`} className="flex items-center gap-2 text-sm bg-slate-950 border border-slate-800 rounded px-3 py-2">
                    <span className="flex-1 truncate">{p.name}</span>
                    <button disabled={!esCanRemove} onClick={() => setEditSaleItems({ ...editSaleItems, [pid]: Math.max(0, qty - 1) })} className="w-7 h-7 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center"><Minus size={11} /></button>
                    <span className="w-8 text-center text-sm font-bold">{qty}</span>
                    <button disabled={!esCanEdit} onClick={() => setEditSaleItems({ ...editSaleItems, [pid]: qty + 1 })} className="w-7 h-7 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-30 disabled:cursor-not-allowed flex items-center justify-center"><Plus size={11} /></button>
                    <span className="w-20 text-right text-xs text-slate-400">{euro((p.price || 0) * qty)}</span>
                    <button disabled={!esCanRemove} onClick={() => { const c = { ...editSaleItems }; delete c[pid]; setEditSaleItems(c); }} data-testid={`edit-sale-remove-${pid}`} className="text-rose-400 hover:text-rose-300 disabled:opacity-30 disabled:cursor-not-allowed"><Trash size={13} /></button>
                  </div>
                );
              })}
            </div>

            {/* Adicionar item */}
            <details className="mt-3 bg-slate-950 border border-slate-800 rounded-lg">
              <summary className="cursor-pointer px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-slate-400 hover:text-amber-400 list-none">+ Adicionar item</summary>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 p-2 max-h-40 overflow-y-auto">
                {products.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    disabled={!esCanEdit}
                    onClick={() => setEditSaleItems({ ...editSaleItems, [p.id]: (editSaleItems[p.id] || 0) + 1 })}
                    className="text-left px-2 py-1.5 rounded bg-slate-900 border border-slate-800 hover:border-amber-500/40 disabled:opacity-30 disabled:cursor-not-allowed text-xs"
                  >
                    <div className="truncate">{p.name}</div>
                    <div className="text-amber-400 font-bold text-[11px]">{euro(p.price)}</div>
                  </button>
                ))}
              </div>
            </details>

            {user?.role === "funcionario" && esHasRemoval && (
              <div className="mt-3" data-testid="edit-sale-removal-reason">
                <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-rose-300/80">
                  Motivo da exclusão (obrigatório — fica pendente de validação da direção)
                </label>
                <textarea
                  value={editSaleReason}
                  onChange={(e) => setEditSaleReason(e.target.value)}
                  rows={2}
                  placeholder="Ex.: item errado / cliente desistiu"
                  className="mt-1.5 w-full bg-slate-950 border border-rose-500/30 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/40"
                />
              </div>
            )}

            <div className="flex items-center justify-between mt-3 pt-3 border-t border-slate-800">
              <span className="text-xs uppercase tracking-widest text-slate-500 font-bold">Total</span>
              <span data-testid="edit-sale-total" className="font-outfit text-2xl font-bold text-amber-300">
                {euro(Object.entries(editSaleItems).reduce((s, [pid, q]) => {
                  const p = products.find((x) => x.id === pid);
                  return s + (p ? p.price * q : 0);
                }, 0))}
              </span>
            </div>

            <div className="flex gap-2 mt-4">
              <button type="button" onClick={() => setEditSale(null)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium">Cancelar</button>
              <button data-testid="edit-sale-submit-btn" onClick={submitEditSale} disabled={!esCanEdit} className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-bold">Guardar alterações</button>
            </div>
          </div>
        </div>
      )}

      {showProfileExtra && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowProfileExtra(false)} data-testid="ficha-profile-extra-modal">
          <form onSubmit={submitProfileExtra} onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-3">
            <div className="flex items-center gap-2">
              <Camera size={22} weight="duotone" className="text-pink-400" />
              <h3 className="font-outfit text-xl font-semibold">Foto / Data nascimento</h3>
            </div>
            <p className="text-xs text-slate-400">Como administrador, podes actualizar a foto e a data sempre que o sócio entender.</p>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Data de nascimento</label>
              <input
                data-testid="ficha-bday-input"
                type="date"
                value={profileForm.birthday || ""}
                onChange={(e) => setProfileForm({ ...profileForm, birthday: e.target.value })}
                className="mt-1 w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Foto (jpg/png, máx 1 MB)</label>
              <input
                data-testid="ficha-photo-input"
                type="file"
                accept="image/*"
                onChange={(e) => onProfilePhoto(e.target.files?.[0])}
                className="mt-1 w-full text-xs text-slate-300"
              />
              {(profileForm.photo_data || data.client.photo_data) && (
                <img src={profileForm.photo_data || data.client.photo_data} alt="foto" className="mt-2 w-24 h-24 rounded-full object-cover border-2 border-amber-400" />
              )}
            </div>
            <div className="flex gap-2 pt-2 flex-wrap">
              <button type="button" onClick={() => setShowProfileExtra(false)} className="flex-1 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700">Cancelar</button>
              {data.client.photo_data && (
                <button type="button" data-testid="ficha-photo-clear" onClick={clearProfilePhoto} className="px-4 py-2.5 rounded-lg bg-rose-950 hover:bg-rose-900 text-rose-300">Remover foto</button>
              )}
              <button data-testid="ficha-profile-submit" type="submit" className="flex-1 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold">Guardar</button>
            </div>
          </form>
        </div>
      )}

      {showDebtDetail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowDebtDetail(false)} data-testid="ficha-debt-detail-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-amber-500/30 rounded-xl w-full max-w-2xl p-5 max-h-[90vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <CurrencyEur size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold">O que está a pagar</h3>
              <span className="ml-auto text-sm text-slate-400">Total: <strong className="text-amber-300">{euro(debt)}</strong></span>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2">
              {(data?.debts || []).length === 0 ? (
                <div className="text-center text-slate-500 py-10 text-sm">Sem valores em aberto.</div>
              ) : (data?.debts || []).map((d) => (
                <div key={d.sale_id} className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-200">
                      {d.tx_number ? <Link to={`/transacoes/${d.tx_number}`} className="font-mono text-amber-400 hover:underline">#{d.tx_number}</Link> : "—"}
                      <span className="text-slate-500 font-normal"> · {new Date(d.created_at).toLocaleString("pt-PT")}</span>
                    </span>
                    <span className="font-bold text-amber-300">{euro(d.outstanding)}</span>
                  </div>
                  <ul className="mt-1 text-xs text-slate-400 space-y-0.5">
                    {(d.items || []).map((it, i) => (
                      <li key={i}>{it.quantity}× {it.product_name} · {euro(it.subtotal)}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <button onClick={() => setShowDebtDetail(false)} className="mt-3 w-full px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 font-medium">Fechar</button>
          </div>
        </div>
      )}

      {showPointsHistory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowPointsHistory(false)} data-testid="ficha-points-history-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-green-500/30 rounded-xl w-full max-w-2xl p-5 max-h-[90vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <Star size={20} weight="fill" className="text-green-400" />
              <h3 className="font-outfit text-xl font-semibold">Extracto de pontos</h3>
              <span className="ml-auto text-sm text-slate-400">Saldo actual: <strong className="text-green-300">{c.points || 0} pt</strong></span>
            </div>
            <p className="text-xs text-slate-400 mb-3">Movimentos de atribuição (+), resgate (−) e ajustes. Clica no # para ver a transação.</p>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {pointsHistory.length === 0 ? (
                <div className="text-center text-slate-500 py-10 text-sm">Sem movimentos.</div>
              ) : pointsHistory.map((h, idx) => {
                const amt = h.amount ?? h.delta ?? 0;
                const pos = amt > 0;
                return (
                  <div key={idx} data-testid="points-hist-row" className="flex items-center gap-3 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800">
                    <div className={`w-12 text-center font-bold ${pos ? "text-green-300" : "text-rose-300"}`}>
                      {pos ? "+" : ""}{amt}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap">
                        <span>{new Date(h.created_at).toLocaleString("pt-PT")}</span>
                        <span className="uppercase tracking-wider text-slate-400">{h.source || "—"}</span>
                        {h.user_email && <span className="text-slate-600">· por {h.user_email}</span>}
                      </div>
                      <div className="text-sm text-slate-200 truncate">{h.note || h.source || "—"}</div>
                    </div>
                    {h.tx_number && (
                      <Link to={`/transacoes/${h.tx_number}`} className="text-[11px] text-amber-400 hover:text-amber-300 font-mono">#{h.tx_number}</Link>
                    )}
                  </div>
                );
              })}
            </div>
            <button onClick={() => setShowPointsHistory(false)} className="mt-3 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">Fechar</button>
          </div>
        </div>
      )}

      {showAccess && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowAccess(false)} data-testid="ficha-access-history-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-5 max-h-[90vh] flex flex-col">
            <div className="flex items-center gap-2 mb-3">
              <ClockCounterClockwise size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold">Histórico de acessos</h3>
              <span className="ml-auto text-xs text-slate-500">{c.name}</span>
            </div>
            <p className="text-xs text-slate-400 mb-3">Registo das entradas na área de sócio (app).</p>
            <div className="flex-1 overflow-y-auto space-y-1.5">
              {(c.access_history || []).length === 0 ? (
                <div className="text-center text-slate-500 py-10 text-sm">Sem acessos registados.</div>
              ) : c.access_history.map((a, idx) => (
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

      {showPresences && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4" onClick={() => setShowPresences(false)} data-testid="ficha-presences-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-lg p-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2 mb-3">
              <CalendarBlank size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold flex-1">Presenças na sede</h3>
              <span className="text-xs text-slate-500">{c.name}</span>
            </div>
            <p className="text-xs text-slate-400 mb-3">
              Igual ao que o sócio vê na app: cada dia com pelo menos um pedido servido conta como presença.
            </p>
            {presences ? <PresenceCalendar data={presences} /> : <div className="text-sm text-slate-500 py-6 text-center">A carregar...</div>}
            <button onClick={() => setShowPresences(false)} className="mt-3 w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">Fechar</button>
          </div>
        </div>
      )}

      {showBadges && (
        <div className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/80 backdrop-blur-sm p-4 overflow-y-auto" onClick={() => setShowBadges(false)} data-testid="ficha-badges-modal">
          <div onClick={(e) => e.stopPropagation()} className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-3xl p-5 my-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center gap-2 mb-2">
              <Medal size={20} weight="duotone" className="text-amber-400" />
              <h3 className="font-outfit text-xl font-semibold flex-1">Conquistas de {c.name}</h3>
              {badges && <span className="text-xs text-amber-300 font-bold">{badges.unlocked}/{badges.total}</span>}
            </div>
            <p className="text-xs text-slate-400 mb-3">Medalhas desbloqueadas na sede — visíveis também no portal do sócio.</p>
            {badges ? <BadgesGrid badges={badges.badges} compact /> : <div className="text-sm text-slate-500 py-6 text-center">A carregar...</div>}
            <button onClick={() => setShowBadges(false)} className="mt-3 w-full px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm">Fechar</button>
          </div>
        </div>
      )}

      {secondCopyTx && (
        <SecondCopyDialog
          tx={secondCopyTx}
          client={data?.client}
          onView={() => printTransaction(secondCopyTx)}
          onClose={() => setSecondCopyTx(null)}
        />
      )}
    </div>
  );
}

const BreakdownCard = ({ label, value, highlight }) => {
  const [revealed, setRevealed] = useState(false);
  useEffect(() => {
    if (revealed) {
      const t = setTimeout(() => setRevealed(false), 8000);
      return () => clearTimeout(t);
    }
  }, [revealed]);
  return (
    <div className={`rounded-xl p-4 border ${highlight ? "bg-amber-500/5 border-amber-500/20" : "bg-slate-900/40 border-slate-800"}`}>
      <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500 flex items-center justify-between gap-1.5">
        <span>{label}</span>
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          data-testid={`reveal-${label.replace(/\s+/g, "-").toLowerCase()}`}
          className="text-slate-500 hover:text-amber-400"
          title={revealed ? "Mascarar" : "Mostrar"}
        >{revealed ? "🙈" : "👁"}</button>
      </div>
      <div className={`mt-2 font-outfit text-xl font-bold ${revealed ? (highlight ? "text-amber-300" : "text-slate-100") : "text-slate-500"}`}>
        {revealed ? value : "••••"}
      </div>
    </div>
  );
};
