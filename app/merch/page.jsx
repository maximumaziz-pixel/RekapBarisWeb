import MerchandisePage from '../../src/views/MerchandisePage.jsx';
import { getAdminWhatsAppNumber } from '../../src/utils/admin-whatsapp.js';

export default function MerchPage() {
  return <MerchandisePage adminWhatsAppNumber={getAdminWhatsAppNumber()} />;
}
