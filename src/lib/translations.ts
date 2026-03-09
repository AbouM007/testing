export interface PageTranslations {
  buyNow: string;
  orderForm: {
    title: string;
    fullName: string;
    phone: string;
    address: string;
    submit: string;
    success: string;
    successDesc: string;
  };
  isRTL: boolean;
}

const translations: Record<string, PageTranslations> = {
  'Arabic (Darija)': {
    buyNow: 'شري دابا',
    orderForm: {
      title: 'أكمل طلبك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الهاتف',
      address: 'العنوان',
      submit: 'تأكيد الطلب',
      success: '✅ تم استلام طلبك!',
      successDesc: 'غادي نتواصلو معاك قريبًا',
    },
    isRTL: true,
  },
  'Arabic': {
    buyNow: 'اشتري الآن',
    orderForm: {
      title: 'أكمل طلبك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الهاتف',
      address: 'العنوان',
      submit: 'تأكيد الطلب',
      success: '✅ تم استلام طلبك!',
      successDesc: 'سنتواصل معك في أقرب وقت',
    },
    isRTL: true,
  },
  'French': {
    buyNow: 'Acheter maintenant',
    orderForm: {
      title: 'Complétez votre commande',
      fullName: 'Nom complet',
      phone: 'Numéro de téléphone',
      address: 'Adresse de livraison',
      submit: 'Confirmer la commande',
      success: '✅ Commande reçue !',
      successDesc: 'Nous vous contacterons bientôt',
    },
    isRTL: false,
  },
  'English': {
    buyNow: 'Buy Now',
    orderForm: {
      title: 'Complete Your Order',
      fullName: 'Full Name',
      phone: 'Phone Number',
      address: 'Delivery Address',
      submit: 'Confirm Order',
      success: '✅ Order Received!',
      successDesc: 'We will contact you shortly',
    },
    isRTL: false,
  },
  'Spanish': {
    buyNow: 'Comprar ahora',
    orderForm: {
      title: 'Completa tu pedido',
      fullName: 'Nombre completo',
      phone: 'Número de teléfono',
      address: 'Dirección de entrega',
      submit: 'Confirmar pedido',
      success: '✅ ¡Pedido recibido!',
      successDesc: 'Nos pondremos en contacto contigo pronto',
    },
    isRTL: false,
  },
  'German': {
    buyNow: 'Jetzt kaufen',
    orderForm: {
      title: 'Bestellung abschließen',
      fullName: 'Vollständiger Name',
      phone: 'Telefonnummer',
      address: 'Lieferadresse',
      submit: 'Bestellung bestätigen',
      success: '✅ Bestellung erhalten!',
      successDesc: 'Wir melden uns bald bei Ihnen',
    },
    isRTL: false,
  },
  'Japanese': {
    buyNow: '今すぐ購入',
    orderForm: {
      title: 'ご注文の完了',
      fullName: '氏名',
      phone: '電話番号',
      address: '配送先住所',
      submit: '注文を確認する',
      success: '✅ ご注文を受け付けました！',
      successDesc: '近日中にご連絡いたします',
    },
    isRTL: false,
  },
  'Portuguese': {
    buyNow: 'Comprar agora',
    orderForm: {
      title: 'Complete seu pedido',
      fullName: 'Nome completo',
      phone: 'Número de telefone',
      address: 'Endereço de entrega',
      submit: 'Confirmar pedido',
      success: '✅ Pedido recebido!',
      successDesc: 'Entraremos em contato em breve',
    },
    isRTL: false,
  },
  'Korean': {
    buyNow: '지금 구매',
    orderForm: {
      title: '주문 완료',
      fullName: '성명',
      phone: '전화번호',
      address: '배송 주소',
      submit: '주문 확인',
      success: '✅ 주문이 접수되었습니다!',
      successDesc: '곧 연락드리겠습니다',
    },
    isRTL: false,
  },
  'Italian': {
    buyNow: 'Acquista ora',
    orderForm: {
      title: 'Completa il tuo ordine',
      fullName: 'Nome completo',
      phone: 'Numero di telefono',
      address: 'Indirizzo di consegna',
      submit: "Conferma l'ordine",
      success: '✅ Ordine ricevuto!',
      successDesc: 'Ti contatteremo presto',
    },
    isRTL: false,
  },
  'Dutch': {
    buyNow: 'Nu kopen',
    orderForm: {
      title: 'Voltooi uw bestelling',
      fullName: 'Volledige naam',
      phone: 'Telefoonnummer',
      address: 'Leveringsadres',
      submit: 'Bestelling bevestigen',
      success: '✅ Bestelling ontvangen!',
      successDesc: 'We nemen binnenkort contact met u op',
    },
    isRTL: false,
  },
  'Turkish': {
    buyNow: 'Hemen satın al',
    orderForm: {
      title: 'Siparişinizi tamamlayın',
      fullName: 'Ad Soyad',
      phone: 'Telefon numarası',
      address: 'Teslimat adresi',
      submit: 'Siparişi onayla',
      success: '✅ Siparişiniz alındı!',
      successDesc: 'En kısa sürede sizinle iletişime geçeceğiz',
    },
    isRTL: false,
  },
  'Hindi': {
    buyNow: 'अभी खरीदें',
    orderForm: {
      title: 'अपना ऑर्डर पूरा करें',
      fullName: 'पूरा नाम',
      phone: 'फोन नंबर',
      address: 'डिलीवरी पता',
      submit: 'ऑर्डर की पुष्टि करें',
      success: '✅ ऑर्डर प्राप्त हुआ!',
      successDesc: 'हम जल्द ही आपसे संपर्क करेंगे',
    },
    isRTL: false,
  },
};

export function getTranslations(language: string): PageTranslations {
  return translations[language] || translations['English'];
}
