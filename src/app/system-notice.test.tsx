import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { click, mount } from "@components/ui/testUtils";
import type { AuthSession } from "@application/ports/auth-port";
import type { AccountSyncState } from "@features/account";
import { useSystemNotice } from "./reveal-notices";

function Probe({ session, sync }: { readonly session: AuthSession | null; readonly sync: AccountSyncState }) {
  const { notice, dismiss } = useSystemNotice(session, sync);
  return <button type="button" onClick={dismiss}>{notice?.title ?? "nada"}</button>;
}
const user: AuthSession = { uid: "u1", email: null };
const pass = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("aviso de login e sincronização", () => {
  afterEach(() => vi.useRealTimers());

  it("falha curta não avisa; a que dura avisa uma vez e some quando resolve", async () => {
    vi.useFakeTimers();
    const { container, rerender, unmount } = await mount(<Probe session={{ ...user, access: "recovering" }} sync="offline" />);
    await pass(5_000);
    expect(container.textContent).toBe("nada");
    await pass(4_000);
    expect(container.textContent).toBe("Não foi possível sincronizar");
    await click(container.querySelector("button")!);
    // Nova tentativa que falha não traz de volta o que a pessoa dispensou.
    await rerender(<Probe session={user} sync="pending" />);
    await rerender(<Probe session={user} sync="error" />);
    await pass(20_000);
    expect(container.textContent).toBe("nada");
    await rerender(<Probe session={user} sync="synced" />);
    await rerender(<Probe session={user} sync="error" />);
    await pass(9_000);
    expect(container.textContent).toBe("Não foi possível sincronizar");
    await unmount();
  });

  it("conta recusada pede novo login na hora; sem conta não há aviso", async () => {
    const { container, rerender, unmount } = await mount(<Probe session={{ ...user, access: "rejected" }} sync="offline" />);
    expect(container.textContent).toBe("Entre novamente na conta");
    await rerender(<Probe session={null} sync="local" />);
    expect(container.textContent).toBe("nada");
    await unmount();
  });
});
