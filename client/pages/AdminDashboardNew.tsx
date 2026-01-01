import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { toast } from "sonner";
import AdminHeader from "@/components/AdminHeader";
import StatCard from "@/components/admin/StatCard";
import { apiClient } from "@/lib/api";

interface AdminSession {
  user_id: string;
  email: string;
  name: string;
  role: "admin" | "manager";
  logged_in_at: string;
}

interface OrderItem {
  product_name: string;
  quantity: number;
  price: number;
  selected_drink?: string;
}

interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  items: OrderItem[];
  total: number;
  order_type: "livraison" | "emporter";
  status: "pending" | "confirmed" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled";
  created_at: string;
  delivery_zone?: string;
}

const STATUS_LABELS: Record<string, string> = {
  pending: "En attente",
  confirmed: "Confirmée",
  preparing: "En préparation",
  ready: "Prête",
  out_for_delivery: "En livraison",
  delivered: "Livrée",
  cancelled: "Annulée",
};

const STATUS_ICONS: Record<string, string> = {
  pending: "⏳",
  confirmed: "✅",
  preparing: "👨‍🍳",
  ready: "📦",
  out_for_delivery: "🚚",
  delivered: "✅",
  cancelled: "❌",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "bg-gray-100 text-gray-800",
  confirmed: "bg-blue-100 text-blue-800",
  preparing: "bg-orange-100 text-orange-800",
  ready: "bg-purple-100 text-purple-800",
  out_for_delivery: "bg-indigo-100 text-indigo-800",
  delivered: "bg-green-100 text-green-800",
  cancelled: "bg-red-100 text-red-800",
};

type TabType = "overview" | "orders" | "statistics" | "products";

export default function AdminDashboardNew() {
  const navigate = useNavigate();
  const [session, setSession] = useState<AdminSession | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [soundEnabled, setSoundEnabled] = useState(
    localStorage.getItem("admin_sound_enabled") !== "false"
  );
  const [activeTab, setActiveTab] = useState<TabType>("overview");

  // Check authentication on mount
  useEffect(() => {
    const checkAuth = () => {
      const sessionStr = localStorage.getItem("admin_session");

      if (!sessionStr) {
        navigate("/admin/login");
        return;
      }

      try {
        const userData = JSON.parse(sessionStr) as AdminSession;

        // Check if session expired (24 hours)
        const loginTime = new Date(userData.logged_in_at);
        const now = new Date();
        const hoursSinceLogin = (now.getTime() - loginTime.getTime()) / 1000 / 60 / 60;

        if (hoursSinceLogin > 24) {
          localStorage.removeItem("admin_session");
          toast.error("Votre session a expiré");
          navigate("/admin/login");
          return;
        }

        setSession(userData);
      } catch (error) {
        localStorage.removeItem("admin_session");
        navigate("/admin/login");
      } finally {
        setIsLoading(false);
      }
    };

    checkAuth();
  }, [navigate]);

  // Fetch orders
  useEffect(() => {
    const fetchOrders = async () => {
      try {
        const { data, error } = await apiClient.get("/orders/admin/all");
        if (!error && data) {
          setAllOrders(data as Order[]);
        }
      } catch (error) {
        console.error("Error fetching orders:", error);
      }
    };

    fetchOrders();

    // Refresh every 3 seconds
    const interval = setInterval(fetchOrders, 3000);
    return () => clearInterval(interval);
  }, []);

  // Filter orders based on role
  const filteredOrders = useMemo(() => {
    if (session?.role === "admin") {
      // Admin sees only active orders
      return allOrders.filter(
        (o) => !["delivered", "cancelled"].includes(o.status)
      );
    }
    // Manager sees all orders
    return allOrders;
  }, [allOrders, session?.role]);

  // Calculate statistics
  const stats = useMemo(() => {
    const today = new Date().toDateString();
    const ordersToday = filteredOrders.filter(
      (o) => new Date(o.created_at).toDateString() === today
    );

    const activeOrders = filteredOrders.filter(
      (o) => !["delivered", "cancelled"].includes(o.status)
    );

    const completedOrders = filteredOrders.filter(
      (o) => o.status === "delivered"
    );

    const todayRevenue = ordersToday
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (o.total || 0), 0);

    const totalRevenue = filteredOrders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + (o.total || 0), 0);

    const avgBasket =
      filteredOrders.length > 0
        ? Math.round(totalRevenue / filteredOrders.length)
        : 0;

    const successRate = filteredOrders.length > 0
      ? (
          ((filteredOrders.filter((o) => o.status !== "cancelled").length /
            filteredOrders.length) *
            100)
        ).toFixed(1)
      : "0";

    return {
      ordersToday: ordersToday.length,
      activeOrders: activeOrders.length,
      todayRevenue,
      totalRevenue,
      completedOrders: completedOrders.length,
      avgBasket,
      successRate,
    };
  }, [filteredOrders]);

  // Prepare chart data
  const revenueChartData = useMemo(() => {
    const last7Days = Array.from({ length: 7 }, (_, i) => {
      const date = new Date();
      date.setDate(date.getDate() - (6 - i));

      const dayOrders = filteredOrders.filter(
        (o) =>
          new Date(o.created_at).toDateString() === date.toDateString() &&
          o.status !== "cancelled"
      );

      const revenue = dayOrders.reduce((sum, o) => sum + (o.total || 0), 0);

      return {
        date: date.toLocaleDateString("fr-FR", {
          day: "2-digit",
          month: "short",
        }),
        revenue,
        orders: dayOrders.length,
      };
    });

    return last7Days;
  }, [filteredOrders]);

  const statusChartData = useMemo(() => {
    const statusCount = filteredOrders.reduce(
      (acc, order) => {
        acc[order.status] = (acc[order.status] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    );

    return Object.entries(statusCount).map(([status, count]) => ({
      name: STATUS_LABELS[status],
      value: count,
    }));
  }, [filteredOrders]);

  const topProductsData = useMemo(() => {
    const productSales: Record<string, number> = {};

    filteredOrders.forEach((order) => {
      if (order.status !== "cancelled") {
        order.items.forEach((item) => {
          productSales[item.product_name] =
            (productSales[item.product_name] || 0) + item.quantity;
        });
      }
    });

    return Object.entries(productSales)
      .map(([name, quantity]) => ({
        name,
        quantity,
      }))
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }, [filteredOrders]);

  const toggleSound = () => {
    const newValue = !soundEnabled;
    setSoundEnabled(newValue);
    localStorage.setItem("admin_sound_enabled", newValue.toString());
    toast.success(newValue ? "🔊 Son activé" : "🔇 Son désactivé");
  };

  if (isLoading || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-5xl mb-4 animate-bounce">🍗</div>
          <p className="text-lg text-muted-foreground">Chargement du dashboard...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Header */}
      <AdminHeader
        userName={session.name}
        userRole={session.role}
        soundEnabled={soundEnabled}
        onToggleSound={toggleSound}
      />

      {/* Main Content */}
      <div className="container mx-auto px-4 py-8">
        {/* Navigation Tabs */}
        <div className="flex gap-3 mb-8 overflow-x-auto pb-2">
          <button
            onClick={() => setActiveTab("overview")}
            className={`px-6 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
              activeTab === "overview"
                ? "bg-primary text-white shadow-lg"
                : "bg-white text-foreground hover:bg-gray-50 border border-gray-200"
            }`}
          >
            📊 Vue d'ensemble
          </button>

          <button
            onClick={() => setActiveTab("orders")}
            className={`px-6 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
              activeTab === "orders"
                ? "bg-primary text-white shadow-lg"
                : "bg-white text-foreground hover:bg-gray-50 border border-gray-200"
            }`}
          >
            📋 Commandes
          </button>

          {session.role === "manager" && (
            <>
              <button
                onClick={() => setActiveTab("statistics")}
                className={`px-6 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                  activeTab === "statistics"
                    ? "bg-primary text-white shadow-lg"
                    : "bg-white text-foreground hover:bg-gray-50 border border-gray-200"
                }`}
              >
                📈 Statistiques
              </button>

              <button
                onClick={() => setActiveTab("products")}
                className={`px-6 py-2 rounded-lg font-semibold whitespace-nowrap transition-all ${
                  activeTab === "products"
                    ? "bg-primary text-white shadow-lg"
                    : "bg-white text-foreground hover:bg-gray-50 border border-gray-200"
                }`}
              >
                🍔 Produits
              </button>
            </>
          )}
        </div>

        {/* TAB 1: OVERVIEW */}
        {activeTab === "overview" && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="space-y-6"
          >
            {/* Statistics Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard
                icon="📊"
                title="Commandes du jour"
                value={stats.ordersToday}
                gradient="bg-gradient-to-br from-blue-500 to-blue-700"
              />

              <StatCard
                icon="⏳"
                title="En cours"
                value={stats.activeOrders}
                gradient="bg-gradient-to-br from-orange-500 to-orange-700"
              />

              <StatCard
                icon="💰"
                title="CA du jour"
                value={`${(stats.todayRevenue / 1000).toFixed(0)}K F`}
                gradient="bg-gradient-to-br from-green-500 to-green-700"
              />

              {session.role === "manager" && (
                <StatCard
                  icon="✅"
                  title="Taux de succès"
                  value={`${stats.successRate}%`}
                  gradient="bg-gradient-to-br from-emerald-500 to-emerald-700"
                />
              )}
            </div>

            {/* Recent Orders */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-xl font-bold mb-4">📋 Dernières commandes</h2>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b-2 border-gray-200">
                    <tr>
                      <th className="text-left py-2 px-4 font-semibold">N°</th>
                      <th className="text-left py-2 px-4 font-semibold">Client</th>
                      <th className="text-left py-2 px-4 font-semibold">Type</th>
                      <th className="text-left py-2 px-4 font-semibold">Total</th>
                      <th className="text-left py-2 px-4 font-semibold">Statut</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.slice(0, 5).map((order) => (
                      <tr key={order.id} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 font-mono font-semibold text-primary">
                          {order.order_number}
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            <p className="font-medium">{order.customer_name}</p>
                            <p className="text-xs text-gray-500">{order.customer_phone}</p>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          {order.order_type === "livraison" ? "🚚 Livraison" : "📦 Emporter"}
                        </td>
                        <td className="py-3 px-4 font-bold text-red-600">
                          {(order.total || 0).toLocaleString()} F
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-semibold ${
                              STATUS_COLORS[order.status]
                            }`}
                          >
                            {STATUS_ICONS[order.status]} {STATUS_LABELS[order.status]}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 2: ORDERS */}
        {activeTab === "orders" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h2 className="text-2xl font-bold mb-6">
                {session.role === "admin"
                  ? "📋 Commandes en cours"
                  : "📋 Toutes les commandes"}
              </h2>

              {filteredOrders.length === 0 ? (
                <div className="text-center py-12">
                  <p className="text-2xl mb-2">😴</p>
                  <p className="text-muted-foreground">Aucune commande pour le moment</p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b-2 border-gray-200 bg-gray-50">
                      <tr>
                        <th className="text-left py-3 px-4 font-semibold">N° Cmd</th>
                        <th className="text-left py-3 px-4 font-semibold">Client</th>
                        <th className="text-left py-3 px-4 font-semibold">Téléphone</th>
                        <th className="text-left py-3 px-4 font-semibold">Type</th>
                        <th className="text-left py-3 px-4 font-semibold">Articles</th>
                        <th className="text-right py-3 px-4 font-semibold">Total</th>
                        <th className="text-left py-3 px-4 font-semibold">Statut</th>
                        <th className="text-left py-3 px-4 font-semibold">Heure</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredOrders.map((order) => (
                        <tr
                          key={order.id}
                          className="border-b border-gray-100 hover:bg-blue-50 transition-colors"
                        >
                          <td className="py-3 px-4 font-mono font-bold text-primary">
                            {order.order_number}
                          </td>
                          <td className="py-3 px-4 font-medium">{order.customer_name}</td>
                          <td className="py-3 px-4 text-gray-600">{order.customer_phone}</td>
                          <td className="py-3 px-4">
                            {order.order_type === "livraison" ? "🚚" : "📦"}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            {order.items
                              .map((item) => `${item.quantity}x ${item.product_name}`)
                              .join(", ")}
                          </td>
                          <td className="py-3 px-4 font-bold text-red-600 text-right">
                            {(order.total || 0).toLocaleString()} F
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`px-3 py-1 rounded-full text-xs font-semibold whitespace-nowrap ${
                                STATUS_COLORS[order.status]
                              }`}
                            >
                              {STATUS_ICONS[order.status]} {STATUS_LABELS[order.status]}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-gray-500 text-xs">
                            {new Date(order.created_at).toLocaleTimeString("fr-FR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* TAB 3: STATISTICS (Manager only) */}
        {activeTab === "statistics" && session.role === "manager" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
            {/* Revenue Chart */}
            <div className="bg-white rounded-xl shadow-lg p-6">
              <h3 className="text-xl font-bold mb-4">📈 Évolution du chiffre d'affaires</h3>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={revenueChartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip
                    formatter={(value) => `${value.toLocaleString()} F`}
                    labelFormatter={(label) => `Date: ${label}`}
                  />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="revenue"
                    stroke="#10B981"
                    strokeWidth={3}
                    name="CA"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {/* Status Distribution */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-xl font-bold mb-4">📊 Répartition par statut</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={statusChartData}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, value }) => `${name} (${value})`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {statusChartData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={
                            [
                              "#6B7280",
                              "#3B82F6",
                              "#F97316",
                              "#8B5CF6",
                              "#6366F1",
                              "#10B981",
                              "#EF4444",
                            ][index % 7]
                          }
                        />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Top Products */}
              <div className="bg-white rounded-xl shadow-lg p-6">
                <h3 className="text-xl font-bold mb-4">🏆 Top 5 produits</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={topProductsData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" angle={-45} textAnchor="end" height={100} />
                    <YAxis />
                    <Tooltip />
                    <Bar dataKey="quantity" fill="#E63946" name="Vendus" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Advanced Stats */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <StatCard
                icon="📊"
                title="Total commandes"
                value={filteredOrders.length.toLocaleString()}
                gradient="bg-gradient-to-br from-blue-500 to-blue-700"
              />

              <StatCard
                icon="💰"
                title="CA Total (FCFA)"
                value={`${(stats.totalRevenue / 1000000).toFixed(1)}M`}
                gradient="bg-gradient-to-br from-green-500 to-green-700"
              />

              <StatCard
                icon="🛒"
                title="Panier moyen"
                value={stats.avgBasket.toLocaleString()}
                subtitle="(FCFA)"
                gradient="bg-gradient-to-br from-purple-500 to-purple-700"
              />

              <StatCard
                icon="✅"
                title="Commandes livrées"
                value={stats.completedOrders}
                gradient="bg-gradient-to-br from-emerald-500 to-emerald-700"
              />

              <StatCard
                icon="📥"
                title="Export"
                value="CSV/Excel"
                gradient="bg-gradient-to-br from-orange-500 to-orange-700"
              />

              <StatCard
                icon="📅"
                title="Période"
                value="7 derniers jours"
                gradient="bg-gradient-to-br from-indigo-500 to-indigo-700"
              />
            </div>
          </motion.div>
        )}

        {/* TAB 4: PRODUCTS (Manager only) */}
        {activeTab === "products" && session.role === "manager" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <div className="bg-white rounded-xl shadow-lg p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-2xl font-bold">🍔 Gestion des produits</h2>
                <button className="bg-primary hover:bg-primary/90 text-white px-4 py-2 rounded-lg font-semibold">
                  ➕ Ajouter produit
                </button>
              </div>

              <p className="text-muted-foreground text-center py-12">
                Gestion des produits - À implémenter
              </p>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
