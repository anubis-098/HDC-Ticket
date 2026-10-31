export const organizationData = [
  {
    name: 'CDC',
    businessUnits: [
      {
        code: '920',
        name: 'Fresh Food',
        departments: [
          'Inventory Fresh',
          'Inventory Frozen',
          'Data Entry FV',
          'Data Entry Frozen',
          'Data Entry FD-FT',
          'Data Entry Seafood',
          'Asset Control Seafood',
          'Operation FV',
          'Operation Seafood',
          'Operation FD-FT',
          'Claim Fresh',
        ],
      },
      {
        code: '890',
        name: 'Dry Food',
        departments: [
          'Inventory Dry',
          'Data Entry',
          'Asset Control Dry',
          'Operation Dry',
          'Claim Dry',
          'Good Return',
        ],
      },
      {
        code: '995',
        name: 'Support',
        departments: [
          'Warehouse Admin',
          'Improvement',
          'Automation',
          'HR',
          'Productivity & KPI',
          'Security',
          'SHE',
          'IT Support',
        ],
      },
    ],
  },
  {
    name: 'HDC',
    businessUnits: [
      {
        code: '894',
        name: 'Operation',
        departments: [
          'Data Entry',
          'Inventory',
          'Inbound',
          'Outbound',
          'Good return',
          'KPI Reporter',
        ],
      },
      {
        code: '894-SUPPORT',
        name: 'Support',
        departments: ['Warehouse Admin', 'Security', 'SHE', 'IT Support'],
      },
    ],
  },
] as const;
