import getHeadersGlobal from "./header-global";

export class HttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly retryAfterSeconds?: number,
    readonly rateLimitRemaining?: number,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

export const feching = async (
  endPoint: string,
  cache: RequestCache = "no-cache",
  method: string,
  body: any = null,
) => {
  // Detectamos si es FormData
  const isFormData = body instanceof FormData;
  const headers = await getHeadersGlobal(body);

  const url = `/api/backend${endPoint}`;

  const options: RequestInit = {
    method,
    cache,
    headers,
    body: isFormData ? body : body ? JSON.stringify(body) : undefined,
    credentials: 'include', // envía cookies en cada request
  };

  try {
    const res = await fetch(url, options);
    const contentType = res.headers.get("content-type");
    const isJSON = contentType?.includes("application/json");
    const responseData = isJSON ? await res.json() : await res.text();

    if (!res.ok) {
      const responseMessage =
        typeof responseData === "object" && responseData !== null
          ? (responseData as { message?: unknown }).message
          : undefined;
      const message = Array.isArray(responseMessage)
        ? responseMessage.join(". ")
        : typeof responseMessage === "string"
          ? responseMessage
          : typeof responseData === "string" && responseData
            ? responseData
            : `Error HTTP ${res.status}`;
      const retryAfter = Number(res.headers.get("Retry-After"));
      const remainingHeader = res.headers.get("X-RateLimit-Remaining");
      const rateLimitRemaining =
        remainingHeader !== null ? Number(remainingHeader) : undefined;

      throw new HttpError(
        message,
        res.status,
        Number.isFinite(retryAfter) && retryAfter > 0
          ? retryAfter
          : undefined,
        rateLimitRemaining !== undefined &&
          Number.isInteger(rateLimitRemaining) &&
          rateLimitRemaining >= 0
          ? rateLimitRemaining
          : undefined,
      );
    }

    return responseData;
  } catch (error: unknown) {
    if (error instanceof HttpError) {
      throw error;
    }

    // En lugar de imprimir todo el objeto, mostramos solo lo esencial
    const message =
      (error instanceof Error && error.message) ||
      "Ocurrió un error al procesar la solicitud.";

    // ⚠️ Quitamos el console.error con JSON.stringify que muestra todo el objeto

    // Lanzamos un Error limpio con solo el mensaje
    throw new Error(message);
  }
};
