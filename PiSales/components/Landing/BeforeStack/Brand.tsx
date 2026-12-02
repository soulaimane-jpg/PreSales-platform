import Image from "next/image";

export default function Brand({ priority = false }: { priority?: boolean }) {
  return (
    <span className="bs-brand">
      <Image
        src="/brand/beforestack-logo.png"
        alt="BeforeStack"
        width={216}
        height={72}
        priority={priority}
      />
    </span>
  );
}
