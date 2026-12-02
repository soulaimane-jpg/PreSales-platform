import Image from "next/image";

export default function Brand({ compact = false }: { compact?: boolean }) {
  return compact ? (
    <span className="bs-mark">
      <Image
        src="/brand/beforestack-mark.png"
        alt="BeforeStack"
        width={42}
        height={46}
      />
    </span>
  ) : (
    <span className="bs-brand">
      <Image
        src="/brand/beforestack-logo.png"
        alt="BeforeStack"
        width={260}
        height={86}
        priority
      />
    </span>
  );
}
