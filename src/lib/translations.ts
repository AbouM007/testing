import { getLanguageFromDialect, isDialectRTL } from '@/lib/country-dialects';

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
  // ── Arabic dialects ──
  'Moroccan Darija': {
    buyNow: 'شري دابا',
    orderForm: {
      title: 'كمّل الطلب ديالك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الهاتف',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ تم استلام الطلب ديالك!',
      successDesc: 'غادي نتواصلو معاك قريبًا',
    },
    isRTL: true,
  },
  'Egyptian Arabic': {
    buyNow: 'اشتري دلوقتي',
    orderForm: {
      title: 'كمّل طلبك',
      fullName: 'الاسم بالكامل',
      phone: 'رقم الموبايل',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ طلبك وصلنا!',
      successDesc: 'هنتواصل معاك في أقرب وقت',
    },
    isRTL: true,
  },
  'Gulf Arabic': {
    buyNow: 'اشتري الحين',
    orderForm: {
      title: 'كمّل طلبك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الجوال',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ تم استلام طلبك!',
      successDesc: 'بنتواصل معاك قريب',
    },
    isRTL: true,
  },
  'Saudi Arabic': {
    buyNow: 'اشتري الحين',
    orderForm: {
      title: 'كمّل طلبك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الجوال',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ تم استلام طلبك!',
      successDesc: 'بنتواصل معاك قريب',
    },
    isRTL: true,
  },
  'Levantine Arabic': {
    buyNow: 'اشتري هلأ',
    orderForm: {
      title: 'كمّل طلبك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الموبايل',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ وصلنا طلبك!',
      successDesc: 'رح نتواصل معك قريبًا',
    },
    isRTL: true,
  },
  'Iraqi Arabic': {
    buyNow: 'اشتري هسه',
    orderForm: {
      title: 'كمّل طلبك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الهاتف',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ وصلنا طلبك!',
      successDesc: 'راح نتواصل وياك قريبًا',
    },
    isRTL: true,
  },
  'Algerian Arabic': {
    buyNow: 'اشري دروك',
    orderForm: {
      title: 'كمّل الطلب نتاعك',
      fullName: 'الاسم الكامل',
      phone: 'رقم التليفون',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ وصلنا الطلب نتاعك!',
      successDesc: 'غادي نتواصلو معاك قريب',
    },
    isRTL: true,
  },
  'Tunisian Arabic': {
    buyNow: 'اشري توّا',
    orderForm: {
      title: 'كمّل الكوماند متاعك',
      fullName: 'الاسم الكامل',
      phone: 'نمرة التليفون',
      address: 'العنوان',
      submit: 'أكّد الكوماند',
      success: '✅ وصلتنا الكوماند متاعك!',
      successDesc: 'باش نتواصلو معاك قريب',
    },
    isRTL: true,
  },
  'Libyan Arabic': {
    buyNow: 'اشتري توّا',
    orderForm: { title: 'كمّل طلبك', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', address: 'العنوان', submit: 'أكّد الطلب', success: '✅ وصلنا طلبك!', successDesc: 'بنتواصل معاك قريب' },
    isRTL: true,
  },
  'Sudanese Arabic': {
    buyNow: 'اشتري هسّع',
    orderForm: { title: 'كمّل طلبك', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', address: 'العنوان', submit: 'أكّد الطلب', success: '✅ وصلنا طلبك!', successDesc: 'حنتواصل معاك قريب' },
    isRTL: true,
  },
  'Yemeni Arabic': {
    buyNow: 'اشتري الحين',
    orderForm: { title: 'كمّل طلبك', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', address: 'العنوان', submit: 'أكّد الطلب', success: '✅ وصلنا طلبك!', successDesc: 'بنتواصل معاك قريب' },
    isRTL: true,
  },
  'Mauritanian Arabic': {
    buyNow: 'اشتري دابا',
    orderForm: { title: 'كمّل الطلب', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', address: 'العنوان', submit: 'أكّد الطلب', success: '✅ وصلنا طلبك!', successDesc: 'غادي نتواصلو معاك قريب' },
    isRTL: true,
  },
  'Chadian Arabic': {
    buyNow: 'اشتري هسّع',
    orderForm: { title: 'كمّل طلبك', fullName: 'الاسم الكامل', phone: 'رقم الهاتف', address: 'العنوان', submit: 'أكّد الطلب', success: '✅ وصلنا طلبك!', successDesc: 'بنتواصل معاك قريب' },
    isRTL: true,
  },
  // ── Base Arabic (MSA fallback) ──
  'Modern Standard Arabic': {
    buyNow: 'اشترِ الآن',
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
  'Arabic': {
    buyNow: 'اشترِ الآن',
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
  // Keep legacy key
  'Arabic (Darija)': {
    buyNow: 'شري دابا',
    orderForm: {
      title: 'كمّل الطلب ديالك',
      fullName: 'الاسم الكامل',
      phone: 'رقم الهاتف',
      address: 'العنوان',
      submit: 'أكّد الطلب',
      success: '✅ تم استلام الطلب ديالك!',
      successDesc: 'غادي نتواصلو معاك قريبًا',
    },
    isRTL: true,
  },
  // ── Persian / Urdu / Hebrew ──
  'Persian': {
    buyNow: 'همین الان بخرید',
    orderForm: { title: 'سفارش خود را تکمیل کنید', fullName: 'نام کامل', phone: 'شماره تلفن', address: 'آدرس', submit: 'تأیید سفارش', success: '✅ سفارش شما دریافت شد!', successDesc: 'به زودی با شما تماس می‌گیریم' },
    isRTL: true,
  },
  'Dari': {
    buyNow: 'همین الان بخرید',
    orderForm: { title: 'سفارش خود را تکمیل کنید', fullName: 'نام کامل', phone: 'شماره تلفن', address: 'آدرس', submit: 'تأیید سفارش', success: '✅ سفارش شما دریافت شد!', successDesc: 'به زودی با شما تماس می‌گیریم' },
    isRTL: true,
  },
  'Urdu': {
    buyNow: 'ابھی خریدیں',
    orderForm: { title: 'اپنا آرڈر مکمل کریں', fullName: 'پورا نام', phone: 'فون نمبر', address: 'پتہ', submit: 'آرڈر کی تصدیق کریں', success: '✅ آرڈر موصول ہوا!', successDesc: 'ہم جلد آپ سے رابطہ کریں گے' },
    isRTL: true,
  },
  'Pashto': {
    buyNow: 'اوس واخلئ',
    orderForm: { title: 'خپل آرډر بشپړ کړئ', fullName: 'بشپړ نوم', phone: 'د ټلیفون شمیره', address: 'پته', submit: 'آرډر تایید کړئ', success: '✅ ستاسو آرډر ترلاسه شو!', successDesc: 'موږ به ډیر ژر تاسو سره اړیکه ونیسو' },
    isRTL: true,
  },
  'Hebrew': {
    buyNow: 'קנה עכשיו',
    orderForm: { title: 'השלם את ההזמנה', fullName: 'שם מלא', phone: 'מספר טלפון', address: 'כתובת', submit: 'אישור הזמנה', success: '✅ ההזמנה התקבלה!', successDesc: 'ניצור איתך קשר בקרוב' },
    isRTL: true,
  },
  // ── European & major languages ──
  'French': {
    buyNow: 'Acheter maintenant',
    orderForm: { title: 'Complétez votre commande', fullName: 'Nom complet', phone: 'Numéro de téléphone', address: 'Adresse de livraison', submit: 'Confirmer la commande', success: '✅ Commande reçue !', successDesc: 'Nous vous contacterons bientôt' },
    isRTL: false,
  },
  'English': {
    buyNow: 'Buy Now',
    orderForm: { title: 'Complete Your Order', fullName: 'Full Name', phone: 'Phone Number', address: 'Delivery Address', submit: 'Confirm Order', success: '✅ Order Received!', successDesc: 'We will contact you shortly' },
    isRTL: false,
  },
  'Spanish': {
    buyNow: 'Comprar ahora',
    orderForm: { title: 'Completa tu pedido', fullName: 'Nombre completo', phone: 'Número de teléfono', address: 'Dirección de entrega', submit: 'Confirmar pedido', success: '✅ ¡Pedido recibido!', successDesc: 'Nos pondremos en contacto contigo pronto' },
    isRTL: false,
  },
  'German': {
    buyNow: 'Jetzt kaufen',
    orderForm: { title: 'Bestellung abschließen', fullName: 'Vollständiger Name', phone: 'Telefonnummer', address: 'Lieferadresse', submit: 'Bestellung bestätigen', success: '✅ Bestellung erhalten!', successDesc: 'Wir melden uns bald bei Ihnen' },
    isRTL: false,
  },
  'Japanese': {
    buyNow: '今すぐ購入',
    orderForm: { title: 'ご注文の完了', fullName: '氏名', phone: '電話番号', address: '配送先住所', submit: '注文を確認する', success: '✅ ご注文を受け付けました！', successDesc: '近日中にご連絡いたします' },
    isRTL: false,
  },
  'Portuguese': {
    buyNow: 'Comprar agora',
    orderForm: { title: 'Complete seu pedido', fullName: 'Nome completo', phone: 'Número de telefone', address: 'Endereço de entrega', submit: 'Confirmar pedido', success: '✅ Pedido recebido!', successDesc: 'Entraremos em contato em breve' },
    isRTL: false,
  },
  'Korean': {
    buyNow: '지금 구매',
    orderForm: { title: '주문 완료', fullName: '성명', phone: '전화번호', address: '배송 주소', submit: '주문 확인', success: '✅ 주문이 접수되었습니다!', successDesc: '곧 연락드리겠습니다' },
    isRTL: false,
  },
  'Italian': {
    buyNow: 'Acquista ora',
    orderForm: { title: 'Completa il tuo ordine', fullName: 'Nome completo', phone: 'Numero di telefono', address: 'Indirizzo di consegna', submit: "Conferma l'ordine", success: '✅ Ordine ricevuto!', successDesc: 'Ti contatteremo presto' },
    isRTL: false,
  },
  'Dutch': {
    buyNow: 'Nu kopen',
    orderForm: { title: 'Voltooi uw bestelling', fullName: 'Volledige naam', phone: 'Telefoonnummer', address: 'Leveringsadres', submit: 'Bestelling bevestigen', success: '✅ Bestelling ontvangen!', successDesc: 'We nemen binnenkort contact met u op' },
    isRTL: false,
  },
  'Turkish': {
    buyNow: 'Hemen satın al',
    orderForm: { title: 'Siparişinizi tamamlayın', fullName: 'Ad Soyad', phone: 'Telefon numarası', address: 'Teslimat adresi', submit: 'Siparişi onayla', success: '✅ Siparişiniz alındı!', successDesc: 'En kısa sürede sizinle iletişime geçeceğiz' },
    isRTL: false,
  },
  'Hindi': {
    buyNow: 'अभी खरीदें',
    orderForm: { title: 'अपना ऑर्डर पूरा करें', fullName: 'पूरा नाम', phone: 'फोन नंबर', address: 'डिलीवरी पता', submit: 'ऑर्डर की पुष्टि करें', success: '✅ ऑर्डर प्राप्त हुआ!', successDesc: 'हम जल्द ही आपसे संपर्क करेंगे' },
    isRTL: false,
  },
  'Russian': {
    buyNow: 'Купить сейчас',
    orderForm: { title: 'Оформите заказ', fullName: 'Полное имя', phone: 'Номер телефона', address: 'Адрес доставки', submit: 'Подтвердить заказ', success: '✅ Заказ получен!', successDesc: 'Мы свяжемся с вами в ближайшее время' },
    isRTL: false,
  },
  'Chinese': {
    buyNow: '立即购买',
    orderForm: { title: '完成您的订单', fullName: '姓名', phone: '电话号码', address: '收货地址', submit: '确认订单', success: '✅ 订单已收到！', successDesc: '我们将尽快与您联系' },
    isRTL: false,
  },
  'Thai': {
    buyNow: 'ซื้อเลย',
    orderForm: { title: 'กรอกข้อมูลสั่งซื้อ', fullName: 'ชื่อ-นามสกุล', phone: 'เบอร์โทรศัพท์', address: 'ที่อยู่จัดส่ง', submit: 'ยืนยันคำสั่งซื้อ', success: '✅ ได้รับคำสั่งซื้อแล้ว!', successDesc: 'เราจะติดต่อกลับในเร็วๆ นี้' },
    isRTL: false,
  },
  'Vietnamese': {
    buyNow: 'Mua ngay',
    orderForm: { title: 'Hoàn tất đơn hàng', fullName: 'Họ và tên', phone: 'Số điện thoại', address: 'Địa chỉ giao hàng', submit: 'Xác nhận đơn hàng', success: '✅ Đã nhận đơn hàng!', successDesc: 'Chúng tôi sẽ liên hệ bạn sớm' },
    isRTL: false,
  },
  'Indonesian': {
    buyNow: 'Beli sekarang',
    orderForm: { title: 'Selesaikan pesanan Anda', fullName: 'Nama lengkap', phone: 'Nomor telepon', address: 'Alamat pengiriman', submit: 'Konfirmasi pesanan', success: '✅ Pesanan diterima!', successDesc: 'Kami akan segera menghubungi Anda' },
    isRTL: false,
  },
  'Malay': {
    buyNow: 'Beli sekarang',
    orderForm: { title: 'Lengkapkan pesanan anda', fullName: 'Nama penuh', phone: 'Nombor telefon', address: 'Alamat penghantaran', submit: 'Sahkan pesanan', success: '✅ Pesanan diterima!', successDesc: 'Kami akan menghubungi anda segera' },
    isRTL: false,
  },
  'Polish': {
    buyNow: 'Kup teraz',
    orderForm: { title: 'Dokończ zamówienie', fullName: 'Imię i nazwisko', phone: 'Numer telefonu', address: 'Adres dostawy', submit: 'Potwierdź zamówienie', success: '✅ Zamówienie przyjęte!', successDesc: 'Wkrótce się z Tobą skontaktujemy' },
    isRTL: false,
  },
  'Romanian': {
    buyNow: 'Cumpără acum',
    orderForm: { title: 'Finalizează comanda', fullName: 'Nume complet', phone: 'Număr de telefon', address: 'Adresa de livrare', submit: 'Confirmă comanda', success: '✅ Comandă primită!', successDesc: 'Vă vom contacta în curând' },
    isRTL: false,
  },
  'Greek': {
    buyNow: 'Αγόρασε τώρα',
    orderForm: { title: 'Ολοκλήρωσε την παραγγελία', fullName: 'Ονοματεπώνυμο', phone: 'Τηλέφωνο', address: 'Διεύθυνση αποστολής', submit: 'Επιβεβαίωση', success: '✅ Η παραγγελία ελήφθη!', successDesc: 'Θα επικοινωνήσουμε σύντομα' },
    isRTL: false,
  },
  'Swedish': {
    buyNow: 'Köp nu',
    orderForm: { title: 'Slutför din beställning', fullName: 'Fullständigt namn', phone: 'Telefonnummer', address: 'Leveransadress', submit: 'Bekräfta beställning', success: '✅ Beställning mottagen!', successDesc: 'Vi kontaktar dig snart' },
    isRTL: false,
  },
  'Bengali': {
    buyNow: 'এখনই কিনুন',
    orderForm: { title: 'আপনার অর্ডার সম্পূর্ণ করুন', fullName: 'পূর্ণ নাম', phone: 'ফোন নম্বর', address: 'ডেলিভারি ঠিকানা', submit: 'অর্ডার নিশ্চিত করুন', success: '✅ অর্ডার গৃহীত হয়েছে!', successDesc: 'শীঘ্রই যোগাযোগ করা হবে' },
    isRTL: false,
  },
  'Filipino': {
    buyNow: 'Bilhin ngayon',
    orderForm: { title: 'Kumpletuhin ang order', fullName: 'Buong pangalan', phone: 'Numero ng telepono', address: 'Address ng delivery', submit: 'I-confirm ang order', success: '✅ Natanggap na ang order!', successDesc: 'Makikipag-ugnayan kami sa iyo sa lalong madaling panahon' },
    isRTL: false,
  },
  'Swahili': {
    buyNow: 'Nunua sasa',
    orderForm: { title: 'Kamilisha oda yako', fullName: 'Jina kamili', phone: 'Nambari ya simu', address: 'Anwani ya utoaji', submit: 'Thibitisha oda', success: '✅ Oda imepokelewa!', successDesc: 'Tutawasiliana nawe hivi karibuni' },
    isRTL: false,
  },
  'Ukrainian': {
    buyNow: 'Купити зараз',
    orderForm: { title: 'Оформіть замовлення', fullName: 'Повне ім\'я', phone: 'Номер телефону', address: 'Адреса доставки', submit: 'Підтвердити замовлення', success: '✅ Замовлення отримано!', successDesc: 'Ми зв\'яжемося з вами найближчим часом' },
    isRTL: false,
  },
};

// Map dialect values from country-dialects to French variants
const FRENCH_DIALECT_KEYS = [
  'Moroccan French', 'Algerian French', 'Tunisian French', 'Lebanese French',
  'Mauritanian French', 'Chadian French', 'Metropolitan French', 'Belgian French',
  'Swiss French', 'Canadian French', 'Senegalese French', 'Ivorian French',
  'Cameroonian French', 'Congolese French', 'Malian French', 'Burkinabé French',
  'Nigerien French', 'Guinean French', 'Haitian French', 'Malagasy French',
  'Beninese French', 'Togolese French', 'Central African French', 'Gabonese French',
  'Rwandan French', 'Burundian French', 'Mauritian French',
];
FRENCH_DIALECT_KEYS.forEach(key => { translations[key] = translations['French']; });

// Map Spanish dialects
const SPANISH_DIALECT_KEYS = [
  'Castilian Spanish', 'Mexican Spanish', 'Colombian Spanish', 'Argentine Spanish',
  'Chilean Spanish', 'Peruvian Spanish', 'Venezuelan Spanish', 'Ecuadorian Spanish',
  'Cuban Spanish', 'Dominican Spanish', 'Guatemalan Spanish', 'Costa Rican Spanish',
  'Honduran Spanish', 'Salvadoran Spanish', 'Panamanian Spanish', 'Uruguayan Spanish',
  'Bolivian Spanish', 'Paraguayan Spanish', 'Nicaraguan Spanish', 'US Spanish',
  'Belizean Spanish', 'Equatorial Guinean Spanish',
];
SPANISH_DIALECT_KEYS.forEach(key => { translations[key] = translations['Spanish']; });

// Map Portuguese dialects
['European Portuguese', 'Brazilian Portuguese', 'Angolan Portuguese', 'Mozambican Portuguese', 'Cape Verdean Portuguese']
  .forEach(key => { translations[key] = translations['Portuguese']; });

// Map German dialects
['Standard German', 'Austrian German', 'Swiss German', 'Belgian German']
  .forEach(key => { translations[key] = translations['German']; });

// Map English dialects
['American English', 'British English', 'Canadian English', 'Australian English', 'New Zealand English',
 'Irish English', 'South African English', 'Nigerian English', 'Ghanaian English', 'Kenyan English',
 'Ugandan English', 'Tanzanian English', 'Jamaican English', 'Trinidad English', 'Barbadian English',
 'Bahamian English', 'Guyanese English', 'Belizean English', 'Indian English', 'Pakistani English',
 'Filipino English', 'Singaporean English', 'Malaysian English', 'Fijian English', 'Namibian English',
 'Zambian English', 'Zimbabwean English', 'Liberian English', 'Sierra Leonean English', 'Gambian English']
  .forEach(key => { translations[key] = translations['English']; });

// Map other dialects to base languages
['Malaysian Malay'].forEach(key => { translations[key] = translations['Malay']; });
['Taiwanese Mandarin', 'Mandarin Chinese'].forEach(key => { translations[key] = translations['Chinese']; });
['Fiji Hindi'].forEach(key => { translations[key] = translations['Hindi']; });

export function getTranslations(language: string): PageTranslations {
  // Direct match first
  if (translations[language]) return translations[language];

  // Try base language derivation
  const baseLang = getLanguageFromDialect(language);
  if (translations[baseLang]) {
    // Also set isRTL based on dialect
    const t = translations[baseLang];
    const rtl = isDialectRTL(language);
    if (rtl !== t.isRTL) {
      return { ...t, isRTL: rtl };
    }
    return t;
  }

  // Fallback to English
  return translations['English'];
}
