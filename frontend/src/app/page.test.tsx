import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Home from "@/app/page";
import { makeBoard } from "@/test/fixtures";

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

// `handler` answers the auth routes; the board route always returns the fixture.
const mockFetch = (handler: (url: string, init?: RequestInit) => Response) => {
  const fn = vi.fn((url: string, init?: RequestInit) =>
    Promise.resolve(
      url === "/api/board" ? jsonResponse(200, makeBoard()) : handler(url, init)
    )
  );
  vi.stubGlobal("fetch", fn);
  return fn;
};

const signIn = async (username: string, password: string) => {
  await userEvent.type(await screen.findByLabelText(/username/i), username);
  await userEvent.type(screen.getByLabelText(/password/i), password);
  await userEvent.click(screen.getByRole("button", { name: /sign in/i }));
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Home", () => {
  it("shows the login form when not signed in", async () => {
    mockFetch(() => jsonResponse(401, {}));
    render(<Home />);
    expect(await screen.findByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(screen.queryByText("Kanban Studio", { selector: "h1" })).toBeInTheDocument();
    expect(screen.queryAllByTestId(/column-/i)).toHaveLength(0);
  });

  it("shows the board when already signed in", async () => {
    mockFetch(() => jsonResponse(200, { username: "user" }));
    render(<Home />);
    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
  });

  it("signs in with valid credentials", async () => {
    const fetchMock = mockFetch((url) =>
      url === "/api/auth/login"
        ? jsonResponse(200, { username: "user" })
        : jsonResponse(401, {})
    );
    render(<Home />);
    await signIn("user", "password");

    expect(await screen.findAllByTestId(/column-/i)).toHaveLength(5);
    const loginCall = fetchMock.mock.calls.find(([url]) => url === "/api/auth/login");
    expect(JSON.parse(loginCall![1]!.body as string)).toEqual({
      username: "user",
      password: "password",
    });
  });

  it("shows an error for invalid credentials", async () => {
    mockFetch(() => jsonResponse(401, {}));
    render(<Home />);
    await signIn("user", "wrong");

    expect(await screen.findByRole("alert")).toHaveTextContent(/invalid/i);
    expect(screen.queryAllByTestId(/column-/i)).toHaveLength(0);
  });

  it("logs out back to the login form", async () => {
    const fetchMock = mockFetch((url) =>
      url === "/api/auth/me"
        ? jsonResponse(200, { username: "user" })
        : jsonResponse(200, { ok: true })
    );
    render(<Home />);
    await userEvent.click(await screen.findByRole("button", { name: /log out/i }));

    expect(await screen.findByRole("button", { name: /sign in/i })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/auth/logout", { method: "POST" });
  });
});
