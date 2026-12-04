export const categoryLabels: Record<string, string> = {
  hardware: 'Hardware & devices', computer: 'Computers', printer: 'Printers',
  internet: 'Internet & networking', network: 'Internet & networking',
  programs: 'Software & business systems', software: 'Software & business systems',
  mail: 'Email', email: 'Email', misc: 'Other categories', other: 'Other categories',
  program_manhattan: 'Manhattan WMoS', program_lois: 'LoIS WMoS',
  hardware_computer: 'Computers & laptops', hardware_printer: 'Printers',
  internet_wifi_no: 'Cannot connect to Wi-Fi', internet_wifi_problem: 'Wi-Fi issues',
  mail_upgrade: 'Mailbox upgrade to 50 GB', mail_other: 'Other',
  computer_password: 'Forgot computer password', computer_new: 'Device for new staff',
  computer_move: 'Move device', computer_other: 'Other',
  printer_a4: 'A4 printer', printer_label: 'Label printer',
  handheld_wifi: 'Wi-Fi disconnects', handheld_power: 'Device will not turn on', handheld_other: 'Other',
  manhattan_new: 'New account', manhattan_reset: 'Password reset', manhattan_locked: 'Locked account',
  manhattan_status: 'Status correction (approval required)', manhattan_other: 'Other',
  lois_new: 'New user', lois_reset: 'Password reset', lois_locked: 'Locked account',
  lois_po: 'Incorrect PO status', lois_supplier: 'Incorrect supplier status', lois_other: 'Other',
  a4_driver: 'Driver installation', a4_quality: 'Poor print quality', a4_jam: 'Persistent paper jam',
  a4_ink: 'Ink depleted', a4_other: 'Other',
  label_driver: 'Driver installation', label_quality: 'Poor print quality',
  label_jam: 'Persistent label jam', label_other: 'Other',
};

export function localizedCategory(category: { name: string; key?: string }, language: 'th' | 'en') {
  return language === 'en' && category.key ? categoryLabels[category.key] ?? category.name : category.name;
}
