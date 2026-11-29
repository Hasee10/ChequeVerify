export function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <span className={`brand${dark ? " brand-dark" : ""}`}>
      <span className="brand-mark">
        <img src={dark ? "/brand/emblem-dark.svg" : "/brand/emblem.svg"} alt="" width="44" height="44" />
      </span>
      <span className="brand-name"><span>Cheque</span><span>Verify</span></span>
    </span>
  );
}
