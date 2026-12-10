import { Vote } from "lucide-react";
import DashboardConfigModal from "./DashboardConfigModal.jsx";
import VotingConfigCard from "./VotingConfigCard.jsx";

export default function VotingConfigModal({ events = [], onRequest, onClose, organizerMode = false }) {
  return (
    <DashboardConfigModal
      title="Konfigurasi E-Voting"
      description={organizerMode ? "Atur nominasi pasukan untuk event milik Anda." : "Hubungkan event dengan nominasi pasukan terpopuler dan harga vote."}
      icon={Vote}
      tone="blue"
      iconAnimation="bounce"
      onClose={onClose}
      footer={<button className="button button-outline" type="button" onClick={onClose}>Batal</button>}
    >
      <VotingConfigCard events={events} onRequest={onRequest} organizerMode={organizerMode} />
    </DashboardConfigModal>
  );
}
