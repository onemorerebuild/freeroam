{ install }:
install {
  pname = "pi-durable";
  lock = ./lock;
  description = "Library that runs agents and keeps what they did";
}
