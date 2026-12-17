import { addDays, type Catalog } from './domain'

const items = [
  ['Muzzarella', 'Salsa de tomate casera, muzzarella y aceitunas verdes.', 11900, 'pizzas'],
  ['Napolitana', 'Muzzarella, tomates frescos, ajo y orégano.', 13900, 'pizzas'],
  ['Fugazzeta', 'Muzzarella, cebolla fileteada y orégano.', 14900, 'pizzas'],
  ['Pepperoni', 'Muzzarella y pepperoni dorado al horno.', 15900, 'pizzas'],
  ['Jamón y morrón', 'Muzzarella, jamón cocido y morrones asados.', 15500, 'pizzas'],
  ['Cuatro quesos', 'Muzzarella, provolone, roquefort y parmesano.', 16900, 'pizzas'],
  ['Combo Clásico', 'Una Muzzarella grande y una gaseosa de 1,5 L.', 14900, 'combos'],
  ['Combo Para compartir', 'Una Muzzarella, una Napolitana y una gaseosa de 1,5 L.', 27900, 'combos'],
  ['Cola 1,5 L', 'Gaseosa cola.', 3900, 'bebidas'],
  ['Lima limón 1,5 L', 'Gaseosa de lima limón.', 3900, 'bebidas'],
] as const

export const demo: Catalog = {
  demo: true,
  settings: { is_open: true, closed_message: '', max_pizzas_per_slot: 4, preorder_mode: false, bank_alias: '', whatsapp_phone: '' },
  products: items.map(([name, description, price, category], index) => ({
    id: `demo-${index}`, name, description, price, category, available: true,
    allow_half_and_half: category === 'pizzas', image_url: null,
    oven_pizzas: index === 6 ? { Muzzarella: 1 } : index === 7 ? { Muzzarella: 1, Napolitana: 1 } : {} as Record<string, number>,
  })),
  zones: [{ id: 'demo-zone-1', name: 'Los Polvorines', fee: 1700 }, { id: 'demo-zone-2', name: 'San Miguel', fee: 2200 },
    { id: 'demo-zone-3', name: 'Grand Bourg', fee: 1900 }],
  slots: [0, 1, 2].flatMap(day => ['20:00', '20:30', '21:00', '21:30'].map((label, index) => ({
    id: `demo-slot-${day}-${index}`, date: addDays('2026-12-18', day), label, max_capacity: 4, reserved_count: (index + day) % 4,
  }))),
}
