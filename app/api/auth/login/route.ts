import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Informe e-mail e senha" }, { status: 400 });
    }

    // Garante conexao com o banco antes de autenticar
    let user;
    try {
      user = await prisma.adminUser.findUnique({ where: { email } });
    } catch (dbErr: any) {
      console.error("LOGIN_DB_ERROR", dbErr);
      return NextResponse.json(
        {
          error:
            "Erro ao conectar no banco de dados. Verifique DATABASE_URL no Vercel e se as tabelas foram criadas (prisma db push).",
        },
        { status: 500 }
      );
    }

    if (!user) {
      // Conta quantos admins existem para mensagem util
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
              "Nenhum administrador cadastrado. Execute o setup: POST /api/setup com o header x-setup-secret (veja DEPLOY_VERCEL.md).",
          },
          { status: 401 }
        );
      }
      return NextResponse.json({ error: "Credenciais invalidas" }, { status: 401 });
    }

    if (!(await verifyPassword(password, user.passwordHash))) {
      return NextResponse.json({ error: "Credenciais invalidas" }, { status: 401 });
    }

    await createSession(user.id, user.email);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("LOGIN_ERROR", e);
    return NextResponse.json(
      {
        error: "Erro interno no login. Confira AUTH_SECRET e DATABASE_URL nas variaveis do Vercel.",
      },
      { status: 500 }
    );
  }
}
