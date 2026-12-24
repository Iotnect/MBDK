import { Building2, HeartPulse, Landmark, Leaf, TrafficCone, TrendingUp, Users, Wifi, type LucideIcon } from 'lucide-react';

export const smartCityDomains: Record<string, { icon: LucideIcon; summary: string; publicTone: string }> = {
    governance: { publicTone: 'bg-civic-700', icon: Landmark, summary: 'Perkhidmatan majlis, aduan dan data terbuka' },
    economy: { publicTone: 'bg-[#96500b]', icon: TrendingUp, summary: 'Perniagaan, permit, warisan dan pelancongan' },
    community: { publicTone: 'bg-[#6b2a6e]', icon: Users, summary: 'Pembelajaran digital, kemahiran dan pekerjaan' },
    living: { publicTone: 'bg-[#b3264a]', icon: HeartPulse, summary: 'Keselamatan, kesihatan dan kediaman' },
    mobility: { publicTone: 'bg-[#1d4f8f]', icon: TrafficCone, summary: 'Trafik, parkir, pengangkutan awam dan EV' },
    environment: { publicTone: 'bg-[#2c6b36]', icon: Leaf, summary: 'Air, udara, sisa, tenaga dan lampu jalan' },
    'digital-infrastructure': { publicTone: 'bg-[#11656d]', icon: Wifi, summary: 'Liputan internet, 5G dan sensor bandar' },
};

export const fallbackDomainIcon = Building2;
