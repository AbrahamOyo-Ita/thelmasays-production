-- ENG-103: the shared booking aggregate can represent a production quote and order.
alter type ops.booking_kind add value if not exists 'production';
