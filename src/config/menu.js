import {
  Dashboard,
  People,
  Assessment,
  FactCheck,
  Recommend,
  Settings,
  ShowChart,
} from "@mui/icons-material";

export const MENU_ITEMS = [
  {
    label: "Dashboard",
    path: "/dashboard",
    icon: Dashboard,
    roles: ["HC/HRD", "ADMIN"],
  },

  {
    label: "Data Operator",
    path: "/data-operator",
    icon: People,
    roles: ["HC/HRD", "ADMIN"],
  },
  {
    label: "Operator Performance",
    path: "/operator-performance",
    icon: ShowChart,
    roles: ["HC/HRD", "ADMIN"],
  },
  {
    label: "Data User",
    path: "/data-user",
    icon: People,
    roles: ["HC/HRD", "ADMIN"],
  },

  {
    label: "Kriteria Penilaian",
    path: "/kriteria",
    icon: Settings,
    roles: ["HC/HRD", "ADMIN"],
  },

  {
    label: "Daftar Penilaian",
    path: "/list-penilaian",
    icon: FactCheck,
    roles: ["HC/HRD", "Supervisor", "ADMIN"],
  },

  {
    label: "Hasil PSI",
    path: "/hasil-penilaian",
    icon: Assessment,
    roles: ["HC/HRD", "Supervisor", "Manager Produksi", "ADMIN"],
  },

  {
    label: "Rekomendasi Keputusan",
    path: "/rekomendasi",
    icon: Recommend,
    roles: ["HC/HRD", "Supervisor", "Manager", "ADMIN"],
  },
];

export function getMenuByRole(role) {
  if (!role) {
    return [];
  }

  return MENU_ITEMS.filter((item) => item.roles.includes(role));
}
