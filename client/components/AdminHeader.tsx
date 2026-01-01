import { LogOut, Home, Volume2, VolumeX } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

interface AdminHeaderProps {
  userName: string;
  userRole: "admin" | "manager";
  soundEnabled: boolean;
  onToggleSound: () => void;
}

export default function AdminHeader({
  userName,
  userRole,
  soundEnabled,
  onToggleSound,
}: AdminHeaderProps) {
  const navigate = useNavigate();

  const handleLogout = () => {
    if (confirm("Voulez-vous vraiment vous déconnecter ?")) {
      localStorage.removeItem("admin_session");
      toast.success("Déconnexion réussie");
      navigate("/admin/login");
    }
  };

  const getRoleConfig = () => {
    if (userRole === "manager") {
      return {
        badge: "👔 MANAGER",
        color: "bg-purple-100 text-purple-800",
      };
    }
    return {
      badge: "👤 ADMIN",
      color: "bg-blue-100 text-blue-800",
    };
  };

  const roleConfig = getRoleConfig();

  return (
    <div className="bg-gradient-to-r from-primary to-red-700 text-white shadow-lg">
      <div className="container mx-auto px-4 py-4">
        <div className="flex items-center justify-between gap-4">
          {/* Left: Logo and Role Badge */}
          <div className="flex items-center gap-4">
            <div className="text-3xl">🍗</div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold">Chicken Master</h1>
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${roleConfig.color}`}>
                {roleConfig.badge}
              </span>
            </div>
          </div>

          {/* Right: User Info and Actions */}
          <div className="flex items-center gap-4">
            {/* User Name */}
            <div className="text-right hidden sm:block">
              <p className="text-sm font-medium">Connecté</p>
              <p className="text-white/90 text-sm">{userName}</p>
            </div>

            {/* Sound Toggle */}
            <button
              onClick={onToggleSound}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              title={soundEnabled ? "Désactiver le son" : "Activer le son"}
            >
              {soundEnabled ? (
                <Volume2 className="w-5 h-5" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
            </button>

            {/* Home Button */}
            <a
              href="/"
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              title="Retour au site"
            >
              <Home className="w-5 h-5" />
            </a>

            {/* Logout Button */}
            <button
              onClick={handleLogout}
              className="p-2 hover:bg-white/20 rounded-lg transition-colors"
              title="Déconnexion"
            >
              <LogOut className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
