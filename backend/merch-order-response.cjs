function merchOrdersForRole(role, orders) {
  if (role === "ADMIN") return orders;
  return orders.map(({ payment, ...order }) => order);
}

module.exports = { merchOrdersForRole };
