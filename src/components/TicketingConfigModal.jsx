import { Ticket } from "lucide-react";
import DashboardConfigModal from "./DashboardConfigModal.jsx";
import TicketingConfigCard from "./TicketingConfigCard.jsx";

export default function TicketingConfigModal({ events = [], onRequest, onClose, organizerMode = false }) {
  return (
    <DashboardConfigModal
      title="Konfigurasi E-Ticketing"
      description={organizerMode ? "Lihat total tiket terjual serta status tiket untuk event milik Anda." : "Atur kategori tiket, harga, dan kuota yang tersedia untuk setiap event."}
      icon={Ticket}
      tone="green"
      iconAnimation="pulse"
      onClose={onClose}
      footer={<button className="button button-outline" type="button" onClick={onClose}>Batal</button>}
    >
      <TicketingConfigCard events={events} onRequest={onRequest} organizerMode={organizerMode} />
    </DashboardConfigModal>
  );
}
