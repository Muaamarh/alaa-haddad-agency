/**
 * إعدادات متجر وكالة علاء حداد
 * يمكنك تعديل رقم الواتساب، روابط التواصل، العملة الافتراضية، وحد الشحن المجاني بسهولة من هذا الملف.
 */
export const STORE_CONFIG = {
  brandName: 'علاء حداد',
  brandSubtitle: 'للجلديات الفاخرة والأزياء العصرية',
  brandEnglish: 'ALAA HADDAD',
  defaultCurrency: 'IQD',
  currencies: {
    IQD: {
      code: 'IQD',
      symbol: 'د.ع',
      shortLabel: 'د.ع',
      label: 'دينار عراقي',
      locale: 'en-US',
    },
    USD: {
      code: 'USD',
      symbol: '$',
      shortLabel: 'USD',
      label: 'دولار أمريكي',
      locale: 'en-US',
    },
  },
  freeShippingThresholdIQD: 250000,
  freeShippingThresholdUSD: 170,
  // استبدل هذا الرقم برقم واتساب الوكالة الفعلي بصيغة دولية بدون + أو مسافات
  whatsappNumber: '9647700000000',
  displayPhone: '+964 770 000 0000',
  email: 'info@alaahaddad-agency.com',
  facebookUrl: 'https://www.facebook.com/alaahaddad93/',
  instagramUrl: 'https://www.instagram.com/',
  workingHours: 'يومياً من 10:00 صباحاً حتى 10:00 مساءً',
  address: 'بغداد — العراق (توصيل لجميع المحافظات)',
  orderPrefix: 'AH',
};
