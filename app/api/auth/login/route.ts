import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";

function dbErrorHint(err: any): { code: string; message: string } {
  const code = String(err?.code || err?.errorCode || "UNKNOWN");
  const msg = String(err?.message || err || "");
  let message =
    "Erro ao conectar no banco. Confira DATABASE_URL e DIRECT_URL no Vercel (Supabase) e faca Redeploy.";

  if (code === "P1000") {
    message =
      "Autenticacao falhou no Postgres (P1000). Senha/usuario incorretos na URL. Se a senha tem @ use %40.";
  } else if (code === "P1001") {
    message =
      "Nao foi possivel alcancar o servidor (P1001). No Vercel use a connection string Pooler do Supabase (porta 6543) em DATABASE_URL.";
  } else if (code === "P1017") {
    message = "Servidor fechou a conexao (P1017). Tente a URL Session/Transaction pooler do Supabase.";
  } else if (code === "P2021" || /does not exist/i.test(msg)) {
    message = "Tabela ausente (P2021). Rode npx prisma db push com a URL do Supabase.";
  } else if (/Can't reach database|ECONNREFUSED|ETIMEDOUT|ENOTFOUND/i.test(msg)) {
    message =
      "Rede/DNS ate o banco falhou. Preferira host pooler.supabase.com (Transaction) na Vercel, nao so db.*.supabase.co.";
  }

  return { code, message };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Informe e-mail e senha" }, { status: 400 });
    }

    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        { error: "DATABASE_URL nao definida no ambiente Vercel (Production).", code: "NO_DATABASE_URL" },
        { status: 500 }
      );
    }

    let user;
    try {
      user = await prisma.adminUser.findUnique({ where: { email } });
    } catch (dbErr: any) {
      console.error("LOGIN_DB_ERROR", {
        code: dbErr?.code,
        message: dbErr?.message,
        meta: dbErr?.meta,
      });
      const { code, message } = dbErrorHint(dbErr);
      return NextResponse.json(
        {
          error: message,
          code,
          // host sem senha, so para diagnostico
          hostHint: (() => {
            try {
              const u = process.env.DATABASE_URL || "";
              const m = u.match(/@([^/:?]+)/);
              return m ? m[1] : null;
            } catch {
              return null;
            }
          })(),
        },
        { status: 500 }
      );
    }

    if (!user) {
      let adminCount = 0;
      try {
        adminCount = await prisma.adminUser.count();
      } catch {
        /* ignore */
      }
      if (adminCount === 0) {
        return NextResponse.json(
          {
            error:
              "Nenhum administrador cadastrado. Execute POST /api/setup com header x-setup-secret.",
          },
          { status: 401 }
        );
      }
      return NextResponse.json({ error: "Credenciais invalidas" }, { status: 401 });
    }

    if ((user as any).active === false) {
      return NextResponse.json(
        { error: "Usuario desativado. Peça ao administrador para reativar." },
        { status: 403 }
      );
    }

    if (!(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: "Credenciais invalidas" }, { status: 401 });
    }

    try {
      await createSession(user.id, user.email, (user as any).role || "admin");
    } catch (e: any) {
      console.error("LOGIN_SESSION_ERROR", e);
      return NextResponse.json(
        {
          error: "Banco OK, mas falhou ao criar sessao. Confira AUTH_SECRET no Vercel.",
          code: "SESSION",
        },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("LOGIN_ERROR", e);
    return NextResponse.json(
      {
        error: "Erro interno no login. Confira AUTH_SECRET e DATABASE_URL nas variaveis do Vercel.",
        code: "LOGIN_INTERNAL",
      },
      { status: 500 }
    );
  }
}
