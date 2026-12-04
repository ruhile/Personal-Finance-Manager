describe("centralized API configuration", () => {
  const originalEnv = process.env;
  const originalFetch = global.fetch;

  beforeEach(() => {
    jest.resetModules();
    process.env = { ...originalEnv };
    localStorage.clear();
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  test("does not fall back to localhost in production when REACT_APP_API_URL is missing", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.REACT_APP_API_URL;
    global.fetch = jest.fn();

    let apiModule;
    jest.isolateModules(() => {
      apiModule = require("./api");
    });

    expect(apiModule.API_BASE_URL).toBe("");
    expect(apiModule.isApiConfigured).toBe(false);

    await expect(apiModule.apiRequest("/api/summary", { auth: false })).rejects.toMatchObject({
      isConfigError: true,
      message: expect.stringContaining("REACT_APP_API_URL"),
    });
    expect(global.fetch).not.toHaveBeenCalled();
  });

  test("strips trailing slashes from REACT_APP_API_URL in production", async () => {
    process.env.NODE_ENV = "production";
    process.env.REACT_APP_API_URL = "https://api.example.com///";
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({ totalIncome: 100 }),
    });

    let apiModule;
    jest.isolateModules(() => {
      apiModule = require("./api");
    });

    expect(apiModule.API_BASE_URL).toBe("https://api.example.com");
    expect(apiModule.isApiConfigured).toBe(true);

    const result = await apiModule.apiRequest("/api/summary", { auth: false });
    expect(result).toEqual({ totalIncome: 100 });
    expect(global.fetch).toHaveBeenCalledWith(
      "https://api.example.com/api/summary",
      expect.objectContaining({ method: "GET" })
    );
  });

  test("defaults to http://localhost:5000 in development when REACT_APP_API_URL is unset", async () => {
    process.env.NODE_ENV = "development";
    delete process.env.REACT_APP_API_URL;
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      headers: { get: () => "application/json" },
      json: async () => ({ status: "ok" }),
    });

    let apiModule;
    jest.isolateModules(() => {
      apiModule = require("./api");
    });

    expect(apiModule.API_BASE_URL).toBe("http://localhost:5000");
    expect(apiModule.isApiConfigured).toBe(true);

    await apiModule.apiRequest("/api/summary", { auth: false });
    expect(global.fetch).toHaveBeenCalledWith(
      "http://localhost:5000/api/summary",
      expect.objectContaining({ method: "GET" })
    );
  });
});
