export type LeadStatus = 'New' | 'Interested' | 'Converted' | 'Lost'
export type Customer = { name: string; initials: string; phone: string; message: string; time: string; status: LeadStatus; color: string; unread?: number }
export type Product = { name: string; category: string; price: number; stock: number; image: string }

export const customers: Customer[] = [
  { name: 'Priya Sharma', initials: 'PS', phone: '+91 98765 43210', message: 'Hi! Is the linen kurta available in medium?', time: '2 min ago', status: 'Interested', color: '#f5dfd4', unread: 2 },
  { name: 'Rahul Verma', initials: 'RV', phone: '+91 98234 56789', message: 'Thank you! I would like to place an order.', time: '12 min ago', status: 'Converted', color: '#d9e8dd' },
  { name: 'Ananya Reddy', initials: 'AR', phone: '+91 99876 12345', message: 'Do you have this in any other colours?', time: '28 min ago', status: 'New', color: '#e8dff0', unread: 1 },
  { name: 'Vikram Patel', initials: 'VP', phone: '+91 98123 45678', message: 'Could you share the delivery details?', time: '1 hour ago', status: 'Interested', color: '#f5e8cd' },
  { name: 'Meera Nair', initials: 'MN', phone: '+91 98456 32109', message: 'Perfect, thanks for your help!', time: '2 hours ago', status: 'Converted', color: '#dce8f1' },
]

export const products: Product[] = [
  { name: 'Everyday Linen Kurta', category: 'Clothing', price: 1899, stock: 24, image: 'https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=160&h=160&fit=crop' },
  { name: 'Classic Tote Bag', category: 'Accessories', price: 1299, stock: 18, image: 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=160&h=160&fit=crop' },
  { name: 'Handcrafted Ceramic Mug', category: 'Home & Living', price: 799, stock: 32, image: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?w=160&h=160&fit=crop' },
  { name: 'Cotton Cushion Cover', category: 'Home & Living', price: 649, stock: 12, image: 'https://images.unsplash.com/photo-1584100936595-c0654b55a2e2?w=160&h=160&fit=crop' },
]

export const salesData = [
  { day: '1 Nov', sales: 1800, previous: 1100 }, { day: '4 Nov', sales: 2700, previous: 1900 },
  { day: '7 Nov', sales: 2200, previous: 1500 }, { day: '10 Nov', sales: 3900, previous: 2300 },
  { day: '13 Nov', sales: 3100, previous: 2800 }, { day: '16 Nov', sales: 4800, previous: 2500 },
  { day: '19 Nov', sales: 4100, previous: 3400 }, { day: '22 Nov', sales: 5900, previous: 3700 },
  { day: '25 Nov', sales: 5100, previous: 3300 }, { day: '28 Nov', sales: 6900, previous: 4200 },
]