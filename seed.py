"""Idempotent realistic seed data for GRAB Jiu Jitsu (Vila Mariana, SP)."""

from datetime import date, timedelta, datetime
import json
from db import get_conn, hash_password, init_db


def _iso_days_ago(days: int, hour: int = 19, minute: int = 30) -> str:
    d = date.today() - timedelta(days=days)
    return f"{d.isoformat()}T{hour:02d}:{minute:02d}:00-03:00"


def seed_if_empty():
    init_db()
    with get_conn() as conn:
        count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if count > 0:
            return

        pw = hash_password("grab123")
        today = date.today()
        created = _iso_days_ago(120, 9, 0)

        users_data = [
            # 1 - Admin / Head-Coach
            (
                "Rodrigo Pardal", "Coach Pardal", "rodrigo@grabjiujitsu.com", pw, "admin",
                "Preta", 4, "adult", "1986-04-12", "(11) 91511-1270",
                "Head-coach e fundador da GRAB Jiu Jitsu. Metodologia modular integrando Gi, No-Gi e Wrestling.",
                "No-Gi", "#161F28", "", None, 12, 100,
                "Sócio / Head-Coach", "ilimitado", 0.0, "em_dia", 1, today.isoformat(), 1, created,
            ),
            # 2 - Coach
            (
                "Marcelo Tavares", "Prof. Marcelo", "marcelo@grabjiujitsu.com", pw, "coach",
                "Preta", 2, "adult", "1989-08-21", "(11) 98422-1102",
                "Instrutor de Jiu-Jitsu com Kimono e coordenador pedagógico da turma GRAB Kids.",
                "Gi", "#1E3A5F", "", None, 18, 100,
                "Equipe Docente", "ilimitado", 0.0, "em_dia", 1, today.isoformat(), 1, created,
            ),
            # 3 - Student (Primary demo)
            (
                "Lucas Mendes", "Luquinha", "lucas@grabjiujitsu.com", pw, "student",
                "Azul", 3, "adult", "1996-02-14", "(11) 99104-3321",
                "Treino 4x na semana dividindo entre Gi e No-Gi. Foco em passagem de guarda e quedas.",
                "Gi", "#1D4ED8", "", None, 48, 50,
                "Plano Ilimitado", "ilimitado", 390.0, "em_dia", 10, (today - timedelta(days=12)).isoformat(), 1, created,
            ),
            # 4 - Guardian (Primary demo parent)
            (
                "Fernanda Costa", "Mãe do Pedro & Sofia", "fernanda@grabjiujitsu.com", pw, "guardian",
                "Branca", 0, "adult", "1987-11-03", "(11) 98871-4490",
                "Mãe do Pedro e da Sofia na turma GRAB Kids Vila Mariana.",
                "Kids", "#334155", "", None, 0, 50,
                "Plano Família Kids", "kids", 540.0, "em_dia", 5, (today - timedelta(days=8)).isoformat(), 1, created,
            ),
            # 5 - Student Ready for Promotion (Blue belt candidate!)
            (
                "Rafael Duarte", "Rafa", "rafael@grabjiujitsu.com", pw, "student",
                "Branca", 4, "adult", "1999-06-19", "(11) 97231-9012",
                "Firme no tatame há 1 ano e meio. Buscando consistência na guarda fechada.",
                "Gi", "#0F766E", "", None, 52, 50,
                "Plano Semestral", "semestral", 350.0, "em_dia", 15, (today - timedelta(days=10)).isoformat(), 1, created,
            ),
            # 6 - Student Competitor
            (
                "Camila Rocha", "Cami", "camila@grabjiujitsu.com", pw, "student",
                "Roxa", 2, "adult", "1994-09-28", "(11) 99455-7731",
                "Competidora de No-Gi e Gi. Especialista em leg locks e raspagens de meia-guarda.",
                "No-Gi", "#6D28D9", "", None, 54, 60,
                "Plano Ilimitado", "ilimitado", 390.0, "em_dia", 10, (today - timedelta(days=14)).isoformat(), 1, created,
            ),
            # 7 - Wellhub Student
            (
                "Bruna Almeida", "Bru", "bruna@grabjiujitsu.com", pw, "student",
                "Azul", 1, "adult", "1997-01-30", "(11) 98112-6620",
                "Treino das 7h da manhã antes do escritório. Apaixonada pela metodologia da GRAB.",
                "Gi", "#0369A1", "", None, 45, 50,
                "Wellhub Gold", "wellhub", 0.0, "wellhub", 1, today.isoformat(), 1, created,
            ),
            # 8 - Wrestling / Brown belt
            (
                "Thiago Nogueira", "Tanque", "thiago@grabjiujitsu.com", pw, "student",
                "Marrom", 3, "adult", "1991-05-07", "(11) 97601-2248",
                "Base de luta olímpica e pressão por cima. Sempre no treino de competição.",
                "Wrestling", "#6B4226", "", None, 59, 70,
                "Plano Ilimitado", "ilimitado", 390.0, "vencendo", 5, (today - timedelta(days=27)).isoformat(), 1, created,
            ),
            # 9 - Absent 14 days (Retention Alert + overdue)
            (
                "Diego Ferreira", "Diegão", "diego@grabjiujitsu.com", pw, "student",
                "Branca", 2, "adult", "1995-12-11", "(11) 96334-8811",
                "Voltando aos treinos noturnos para melhorar condicionamento.",
                "Gi", "#B45309", "", None, 22, 40,
                "Plano Mensal", "mensal", 420.0, "atrasado", 10, (today - timedelta(days=45)).isoformat(), 1, created,
            ),
            # 10 - Absent 11 days (Retention Alert)
            (
                "Juliana Pires", "Ju", "juliana@grabjiujitsu.com", pw, "student",
                "Azul", 0, "adult", "1993-03-25", "(11) 98902-1144",
                "Foco em No-Gi e defesa pessoal.",
                "No-Gi", "#BE123C", "", None, 18, 50,
                "Plano Ilimitado", "ilimitado", 390.0, "em_dia", 20, (today - timedelta(days=5)).isoformat(), 1, created,
            ),
            # 11 - Absent 19 days (Critical Retention + overdue)
            (
                "Matheus Santos", "Math", "matheus@grabjiujitsu.com", pw, "student",
                "Branca", 1, "adult", "2000-07-08", "(11) 95412-3099",
                "Iniciante em Gi e Wrestling.",
                "Gi", "#475569", "", None, 14, 40,
                "Plano Mensal", "mensal", 420.0, "atrasado", 5, (today - timedelta(days=50)).isoformat(), 1, created,
            ),
            # 12 - Purple belt ready for Brown
            (
                "Gabriel Lima", "Gabi", "gabriel@grabjiujitsu.com", pw, "student",
                "Roxa", 4, "adult", "1992-10-16", "(11) 99201-7410",
                "7 anos de tatame. Ajudando os faixas brancas nos treinos de fundamentos.",
                "Gi", "#4C1D95", "", None, 63, 65,
                "Plano Anual", "anual", 320.0, "em_dia", 10, (today - timedelta(days=11)).isoformat(), 1, created,
            ),
            # 13 - Kids Student 1 (Pedro Costa, child of Fernanda #4)
            (
                "Pedro Costa", "Pedrinho", "pedro.kids@grabjiujitsu.com", pw, "student",
                "Cinza", 2, "kids", "2017-03-18", "(11) 98871-4490",
                "Adora quedas e rolamentos! Super atento nas aulas de quarta e sábado.",
                "Kids", "#0284C7", "", 4, 27, 30,
                "Plano Kids 2x", "kids", 290.0, "em_dia", 5, (today - timedelta(days=8)).isoformat(), 1, created,
            ),
            # 14 - Kids Student 2 (Sofia Costa, child of Fernanda #4)
            (
                "Sofia Costa", "Sofi", "sofia.kids@grabjiujitsu.com", pw, "student",
                "Branca", 3, "kids", "2019-07-22", "(11) 98871-4490",
                "Começou há 6 meses e já domina a fuga de quadril!",
                "Kids", "#0D9488", "", 4, 20, 25,
                "Plano Kids 2x", "kids", 250.0, "em_dia", 5, (today - timedelta(days=8)).isoformat(), 1, created,
            ),
            # 15 - Kids Student 3 (Enzo)
            (
                "Enzo Oliveira", "Enzo", "enzo.kids@grabjiujitsu.com", pw, "student",
                "Amarela", 1, "kids", "2016-05-09", "(11) 97743-5521",
                "Competidor mirim focado no Festival GRAB Kids.",
                "Kids", "#CA8A04", "", None, 19, 30,
                "Plano Kids Ilimitado", "kids", 330.0, "vencendo", 5, (today - timedelta(days=26)).isoformat(), 1, created,
            ),
        ]

        conn.executemany(
            """
            INSERT INTO users (
                name, nickname, email, password_hash, role, belt, stripes, belt_system,
                birth_date, phone, bio, favorite_modality, avatar_color, avatar_url,
                guardian_id, classes_since_grad, target_classes_for_grad,
                plan_name, plan_type, plan_price, payment_status, payment_due_day,
                last_payment_date, active, created_at
            ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
            """,
            users_data,
        )

        # Classes across the week (0=Seg .. 6=Dom)
        classes_data = [
            # Segunda (0)
            ("Gi Fundamentos", "Gi", 0, "07:00", "08:00", 1, "Módulo 03: Retenção e Reposição de Guarda", 28),
            ("No-Gi / Grappling", "No-Gi", 0, "12:15", "13:15", 1, "Módulo 03: Entradas de Single Leg e Bodylock", 26),
            ("Jiu-Jitsu Kids", "Kids", 0, "17:30", "18:30", 2, "Coordenação, Equilíbrio & Respeito", 22),
            ("Gi Todos os Níveis", "Gi", 0, "19:00", "20:15", 2, "Módulo 03: Passagem Toreando & Leg Drag", 32),
            ("No-Gi / Grappling", "No-Gi", 0, "20:15", "21:30", 1, "Módulo 03: Controle das Costas & Mata-Leão", 30),
            # Terça (1)
            ("No-Gi / Grappling", "No-Gi", 1, "07:00", "08:00", 1, "Módulo 03: Handfighting e Pummeling", 26),
            ("Gi Todos os Níveis", "Gi", 1, "12:15", "13:15", 2, "Módulo 03: Raspagem de Laço e De La Riva", 26),
            ("Wrestling / Quedas", "Wrestling", 1, "18:00", "19:00", 1, "Double Leg & Defesa de Brawl na Parede", 24),
            ("Gi Todos os Níveis", "Gi", 1, "19:15", "20:30", 2, "Módulo 03: Ataques Cruzados da Montada", 32),
            ("Treino de Competição", "Competição", 1, "20:30", "21:45", 1, "Sparring Situacional — Pontuação IBJJF/ADCC", 24),
            # Quarta (2)
            ("Gi Fundamentos", "Gi", 2, "07:00", "08:00", 2, "Módulo 03: Fuga dos 100kg e Esgrima", 28),
            ("No-Gi / Grappling", "No-Gi", 2, "12:15", "13:15", 1, "Módulo 03: Kimura Trap System", 26),
            ("Jiu-Jitsu Kids", "Kids", 2, "17:30", "18:30", 2, "Quedas Seguras & Trabalho em Equipe", 22),
            ("Gi Todos os Níveis", "Gi", 2, "19:00", "20:15", 2, "Módulo 03: Triângulo e Omoplata em Cadeia", 32),
            ("No-Gi / Grappling", "No-Gi", 2, "20:15", "21:30", 1, "Módulo 03: Passagem Half-Guard com Pressão", 30),
            # Quinta (3)
            ("No-Gi / Grappling", "No-Gi", 3, "07:00", "08:00", 1, "Módulo 03: Arm-Drag e Ida às Costas", 26),
            ("Gi Todos os Níveis", "Gi", 3, "12:15", "13:15", 2, "Módulo 03: Estrangulamentos de Lapela", 26),
            ("Wrestling / Quedas", "Wrestling", 3, "18:00", "19:00", 1, "Snap Down, Front Headlock & Go Behind", 24),
            ("Gi Todos os Níveis", "Gi", 3, "19:15", "20:30", 2, "Módulo 03: Revisão Prática + Rolas Específicos", 32),
            ("Treino de Competição", "Competição", 3, "20:30", "21:45", 1, "Lutas de 6 min c/ Arbitragem", 24),
            # Sexta (4)
            ("Gi Fundamentos", "Gi", 4, "07:00", "08:00", 2, "Módulo 03: Conexão Queda → Passagem", 28),
            ("No-Gi / Grappling", "No-Gi", 4, "12:15", "13:15", 1, "Módulo 03: Guilhotina High-Elbow", 26),
            ("Jiu-Jitsu Kids", "Kids", 4, "17:30", "18:30", 2, "Jogos de Posição & Luta Lúdica", 22),
            ("Gi & No-Gi Sparring", "Gi", 4, "19:00", "20:30", 1, "Sexta de Rolas Livres & Revisão", 34),
            # Sábado (5)
            ("Jiu-Jitsu Kids", "Kids", 5, "09:30", "10:30", 2, "Tatame Aberto Kids & Pais", 24),
            ("Open Mat GRAB (Gi & No-Gi)", "No-Gi", 5, "10:30", "12:00", 1, "Treino Geral de Integração da Equipe", 40),
            # Domingo (6)
            ("Open Mat & Mobilidade", "Gi", 6, "10:00", "11:30", 1, "Drills Técnicos Leves & Mobilidade de Quadril", 30),
        ]
        conn.executemany(
            """
            INSERT INTO classes (title, modality, day_of_week, start_time, end_time, coach_id, weekly_module, capacity)
            VALUES (?,?,?,?,?,?,?,?)
            """,
            classes_data,
        )

        # Fetch classes indexed by day_of_week so check-ins match real weekday classes
        all_classes = conn.execute("SELECT id, modality, day_of_week FROM classes").fetchall()
        classes_by_day = {}
        for cl in all_classes:
            classes_by_day.setdefault(cl["day_of_week"], []).append(cl)

        # Seed check-ins across the last 45 days
        # Active students get regular check-ins; absent students stop >10 days ago
        student_profiles = {
            3: {"min_days_ago": 1, "freq": 2, "prefs": ["Gi", "No-Gi", "Wrestling"]},     # Lucas
            5: {"min_days_ago": 1, "freq": 2, "prefs": ["Gi", "No-Gi"]},                  # Rafael
            6: {"min_days_ago": 1, "freq": 2, "prefs": ["No-Gi", "Competição", "Gi"]},    # Camila
            7: {"min_days_ago": 2, "freq": 3, "prefs": ["Gi"]},                           # Bruna
            8: {"min_days_ago": 1, "freq": 2, "prefs": ["Wrestling", "No-Gi", "Competição"]},  # Thiago
            9: {"min_days_ago": 14, "freq": 3, "prefs": ["Gi"]},                          # Diego (absent 14d)
            10: {"min_days_ago": 11, "freq": 3, "prefs": ["No-Gi", "Gi"]},                # Juliana (absent 11d)
            11: {"min_days_ago": 19, "freq": 4, "prefs": ["Gi"]},                         # Matheus (absent 19d)
            12: {"min_days_ago": 1, "freq": 2, "prefs": ["Gi", "No-Gi"]},                 # Gabriel
            13: {"min_days_ago": 2, "freq": 3, "prefs": ["Kids"]},                        # Pedro Kids
            14: {"min_days_ago": 2, "freq": 3, "prefs": ["Kids"]},                        # Sofia Kids
            15: {"min_days_ago": 1, "freq": 3, "prefs": ["Kids"]},                        # Enzo Kids
        }

        checkin_rows = []
        for uid, cfg in student_profiles.items():
            for d_ago in range(cfg["min_days_ago"], 45):
                if (d_ago + uid) % cfg["freq"] != 0:
                    continue
                target_d = today - timedelta(days=d_ago)
                wd = target_d.weekday()
                day_classes = classes_by_day.get(wd, [])
                if not day_classes:
                    continue
                chosen = None
                for pref in cfg["prefs"]:
                    for cl in day_classes:
                        if cl["modality"] == pref:
                            chosen = cl
                            break
                    if chosen:
                        break
                if chosen is None:
                    if "Kids" in cfg["prefs"]:
                        continue
                    chosen = day_classes[0]
                method = "qrcode" if (d_ago + uid) % 3 != 0 else "app"
                checkin_rows.append(
                    (
                        uid,
                        chosen["id"],
                        target_d.isoformat(),
                        chosen["modality"],
                        method,
                        uid,
                        f"{target_d.isoformat()}T19:10:00-03:00",
                    )
                )

        conn.executemany(
            """
            INSERT OR IGNORE INTO checkins (user_id, class_id, class_date, modality, method, checked_by, created_at)
            VALUES (?,?,?,?,?,?,?)
            """,
            checkin_rows,
        )

        # Seed Graduation History
        graduations_data = [
            (3, "Branca", 4, 1, (today - timedelta(days=420)).isoformat(), 120, "Excelente evolução nas raspagens de guarda fechada."),
            (3, "Azul", 0, 1, (today - timedelta(days=330)).isoformat(), 45, "Promovido à Faixa Azul! Maturidade técnica e respeito no tatame."),
            (3, "Azul", 1, 1, (today - timedelta(days=230)).isoformat(), 50, "1º grau na Azul — consistência nos treinos de Gi e No-Gi."),
            (3, "Azul", 2, 2, (today - timedelta(days=135)).isoformat(), 50, "2º grau na Azul — ótimo desempenho no Paulista."),
            (3, "Azul", 3, 1, (today - timedelta(days=55)).isoformat(), 50, "3º grau na Azul — evolução clara nas quedas de Wrestling."),
            (5, "Branca", 4, 2, (today - timedelta(days=70)).isoformat(), 45, "4º grau na Branca. Foco nos detalhes finais para a Azul."),
            (6, "Roxa", 2, 1, (today - timedelta(days=90)).isoformat(), 60, "2º grau na Roxa após pódio no ADCC Open."),
            (12, "Roxa", 4, 1, (today - timedelta(days=80)).isoformat(), 65, "4º grau na Roxa — liderança exemplar no tatame."),
            (13, "Cinza", 2, 2, (today - timedelta(days=60)).isoformat(), 30, "2º grau na Cinza Kids! Disciplina e espírito de equipe."),
            (14, "Branca", 3, 2, (today - timedelta(days=45)).isoformat(), 25, "3º grau na Branca Kids! Muito dedicada nas aulas."),
        ]
        conn.executemany(
            """
            INSERT INTO graduations (user_id, belt, stripes, awarded_by, awarded_at, classes_count, notes)
            VALUES (?,?,?,?,?,?,?)
            """,
            graduations_data,
        )

        # Seed Competitions
        competitions_data = [
            (3, "Campeonato Paulista de Jiu-Jitsu (FPJJ)", (today - timedelta(days=110)).isoformat(), "Gi", "Adulto / Azul / Leve", "ouro", 1, "4 lutas, 3 finalizações no arco-e-flecha.", created),
            (3, "Copa São Paulo No-Gi", (today - timedelta(days=48)).isoformat(), "No-Gi", "Adulto / Intermediário / -76kg", "prata", 1, "Final decidida nos pontos após vitória na semifinal por mata-leão.", created),
            (6, "ADCC Open São Paulo", (today - timedelta(days=85)).isoformat(), "No-Gi", "Feminino / Avançado / -60kg", "ouro", 1, "Campeã da categoria com finalização em chave de calcanhar.", created),
            (6, "Brasileiro CBJJ", (today - timedelta(days=180)).isoformat(), "Gi", "Adulto / Roxa / Pena", "bronze", 1, "Pódio no ginásio José Corrêa.", created),
            (8, "Sul-Americano No-Gi", (today - timedelta(days=65)).isoformat(), "Wrestling", "Master 1 / Pesado", "ouro", 1, "Domínio completo nas quedas.", created),
            (12, "Open Curitiba CBJJ", (today - timedelta(days=40)).isoformat(), "Gi", "Adulto / Roxa / Médio", "prata", 1, "Ótima campanha representando a GRAB.", created),
            (13, "Festival GRAB Kids & Amigos", (today - timedelta(days=52)).isoformat(), "Kids", "Infantil B / Cinza", "ouro", 1, "Lutas respeitosas e muita torcida da família!", created),
            (15, "Copa Kids São Paulo", (today - timedelta(days=34)).isoformat(), "Kids", "Infanto-Juvenil / Amarela", "prata", 1, "Duas vitórias por pontos.", created),
        ]
        conn.executemany(
            """
            INSERT INTO competitions (user_id, event_name, event_date, modality, division, medal, verified, notes, created_at)
            VALUES (?,?,?,?,?,?,?,?,?)
            """,
            competitions_data,
        )

        # Seed Feed Posts using generated photos
        posts_data = [
            (
                1,
                "/assets/photos/treino-nogi.png",
                "Quinta de No-Gi pegado na Vila Mariana! Ajustando entradas de Single Leg e controle de esgrima do Módulo 03. Orgulho da entrega de todo mundo hoje no tatame.",
                "No-Gi",
                json.dumps([3, 6, 8]),
                _iso_days_ago(1, 21, 15),
            ),
            (
                2,
                "/assets/photos/treino-gi.png",
                "Turma das 19h de Gi com casa cheia! Trabalhamos passagem toreando conectada ao leg drag. Quem veio hoje já somou mais um ponto pro próximo grau!",
                "Gi",
                json.dumps([3, 5, 7, 12]),
                _iso_days_ago(2, 20, 40),
            ),
            (
                1,
                "/assets/photos/graduacao-equipe.png",
                "Família GRAB reunida após a cerimônia de graus! Jiu-Jitsu é ciência, respeito e constância. Parabéns a todos que receberam reconhecimento no tatame.",
                "Graduação",
                json.dumps([3, 5, 6, 12]),
                _iso_days_ago(5, 12, 30),
            ),
            (
                2,
                "/assets/photos/treino-kids.png",
                "Energia lá em cima na nossa turma GRAB Kids! Hoje o foco foi equilíbrio, postura e respeito ao colega. Pais, já atualizamos as avaliações pedagógicas no app!",
                "Kids",
                json.dumps([13, 14, 15]),
                _iso_days_ago(3, 18, 45),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO posts (author_id, image_url, caption, modality, tagged_user_ids, created_at)
            VALUES (?,?,?,?,?,?)
            """,
            posts_data,
        )

        # Likes and comments
        likes = [
            (1, 3, _iso_days_ago(1, 21, 25)),
            (1, 6, _iso_days_ago(1, 21, 30)),
            (1, 8, _iso_days_ago(1, 21, 35)),
            (1, 12, _iso_days_ago(1, 22, 0)),
            (2, 3, _iso_days_ago(2, 20, 50)),
            (2, 5, _iso_days_ago(2, 21, 0)),
            (2, 7, _iso_days_ago(2, 21, 15)),
            (3, 3, _iso_days_ago(5, 13, 0)),
            (3, 4, _iso_days_ago(5, 14, 0)),
            (3, 5, _iso_days_ago(5, 13, 20)),
            (3, 6, _iso_days_ago(5, 13, 25)),
            (4, 4, _iso_days_ago(3, 19, 10)),
            (4, 3, _iso_days_ago(3, 19, 20)),
        ]
        conn.executemany("INSERT INTO post_likes (post_id, user_id, created_at) VALUES (?,?,?)", likes)

        comments = [
            (1, 3, "Treino absurdo! Os ajustes no handfighting mudaram meu jogo.", _iso_days_ago(1, 21, 32)),
            (1, 6, "Bora pra cima time! Semana que vem tem mais sparring.", _iso_days_ago(1, 21, 45)),
            (2, 5, "Valeu pelos detalhes da pegada na calça, Prof. Marcelo! Oss!", _iso_days_ago(2, 21, 5)),
            (4, 4, "O Pedro e a Sofia saíram da aula falando da brincadeira de equilíbrio! Obrigada prof!", _iso_days_ago(3, 19, 15)),
        ]
        conn.executemany("INSERT INTO post_comments (post_id, user_id, body, created_at) VALUES (?,?,?,?)", comments)

        # Announcements (Official Wall)
        announcements_data = [
            (
                1,
                "Seminário Interno de Wrestling & Quedas para Jiu-Jitsu",
                "Neste sábado às 10h30 teremos nosso aulão especial unindo Gi, No-Gi e Wrestling na Vila Mariana. Aberto a todas as faixas da GRAB. Confirme sua presença abaixo para organizarmos os tatames!",
                "Evento",
                1,
                (today + timedelta(days=4)).isoformat(),
                _iso_days_ago(2, 10, 0),
            ),
            (
                1,
                "Graduação Semestral GRAB 2026 — Pré-lista Aberta",
                "Nosso exame e cerimônia oficial de faixas e graus acontece no último sábado do mês! Lembrete: o app calcula sua meta de treinos, mas a aprovação final é sempre dos professores avaliando postura, técnica e constância.",
                "Graduação",
                1,
                (today + timedelta(days=18)).isoformat(),
                _iso_days_ago(4, 15, 0),
            ),
            (
                2,
                "Aulão Especial Kids + Pais no Tatame",
                "Na próxima semana teremos uma aula especial onde pais e responsáveis poderão entrar no tatame com as crianças para vivenciar os fundamentos da metodologia GRAB Kids. Venham com roupa confortável!",
                "Kids",
                0,
                (today + timedelta(days=11)).isoformat(),
                _iso_days_ago(1, 16, 0),
            ),
        ]
        conn.executemany(
            """
            INSERT INTO announcements (author_id, title, body, category, pinned, event_date, created_at)
            VALUES (?,?,?,?,?,?,?)
            """,
            announcements_data,
        )

        rsvps = [
            (1, 3, "going", _iso_days_ago(1, 12, 0)),
            (1, 5, "going", _iso_days_ago(1, 14, 0)),
            (1, 6, "going", _iso_days_ago(1, 15, 0)),
            (1, 8, "going", _iso_days_ago(1, 18, 0)),
            (2, 3, "going", _iso_days_ago(3, 9, 0)),
            (2, 5, "going", _iso_days_ago(3, 10, 0)),
            (3, 4, "going", _iso_days_ago(0, 11, 0)),
        ]
        conn.executemany(
            "INSERT INTO announcement_rsvps (announcement_id, user_id, status, created_at) VALUES (?,?,?,?)",
            rsvps,
        )

        # Channels (replacing WhatsApp groups)
        channels_data = [
            ("geral", "#geral", "Avisos rápidos do dia a dia, achados e perdidos e integração da equipe GRAB.", "Geral", 0),
            ("gi-kimono", "#gi-kimono", "Dúvidas técnicas dos módulos de Kimono, dicas de pegada e vídeos de estudo.", "Gi", 0),
            ("no-gi-grappling", "#no-gi-grappling", "Troca de conhecimento sobre Grappling, No-Gi e controle sem pano.", "No-Gi", 0),
            ("wrestling", "#wrestling", "Quedas, handfighting, entradas e preparação física para luta em pé.", "Wrestling", 0),
            ("competicao", "#competicao", "Logística de campeonatos, pesagem, chaves CBJJ/IBJJF/ADCC e torcida GRAB.", "Competição", 0),
            ("kids-pais", "#kids-pais", "Canal direto entre professores e pais da turma GRAB Kids.", "Kids", 0),
        ]
        conn.executemany(
            "INSERT INTO channels (slug, name, description, modality, readonly_for_students) VALUES (?,?,?,?,?)",
            channels_data,
        )

        messages_data = [
            (1, 1, "Pessoal, bem-vindos ao novo app oficial da GRAB! A ideia aqui é centralizar tudo: treinos, evolução, fotos e avisos sem bagunça de grupo de WhatsApp.", '{"OSS": [3,5,6,12], "🔥": [3,8]}', _iso_days_ago(3, 9, 15)),
            (1, 3, "Ficou animal demais! Muito fácil ver quantos treinos faltam pro próximo grau.", '{"👏": [1,2]}', _iso_days_ago(3, 10, 2)),
            (1, 7, "Lembrando a galera das 7h que amanhã tem café passado na recepção depois do treino!", '{"🔥": [3,5], "💪": [1]}', _iso_days_ago(1, 8, 30)),
            (2, 2, "Módulo 03 desta semana no Gi: conectando passagem Toreando com Leg Drag quando o guardeiro fecha o joelho.", '{"OSS": [3,5,12]}', _iso_days_ago(2, 14, 0)),
            (2, 5, "Professor, na segunda opção do Leg Drag a mão da lapela vai por baixo da perna ou na gola?", '{}', _iso_days_ago(2, 15, 10)),
            (2, 2, "Vai na gola cruzada assim que você estabiliza o quadril no tatame. Hoje às 19h revisamos esse detalhe!", '{"OSS": [5]}', _iso_days_ago(2, 15, 22)),
            (3, 1, "Galera do No-Gi: atenção à transição do Bodylock para a meia-guarda montada hoje às 20h15.", '{"💪": [3,6,8]}', _iso_days_ago(1, 17, 45)),
            (4, 8, "Quem topa chegar 15 min antes na terça pra aquecer pummeling e entrada de single leg?", '{"🔥": [3,6]}', _iso_days_ago(1, 19, 0)),
            (5, 6, "As inscrições do Open São Paulo encerram sexta! Quem da GRAB vai descer nessa?", '{"💪": [3,8,12]}', _iso_days_ago(2, 11, 20)),
            (5, 3, "Já garantido no Azul Leve Gi e No-Gi! Bora representar a Vila Mariana.", '{"OSS": [1,6,8]}', _iso_days_ago(2, 11, 45)),
            (6, 2, "Pais da turma Kids: lembrando de conferir a garrafinha com nome na mochila e chegar 5 minutinhos antes para a saudação inicial.", '{"👏": [4]}', _iso_days_ago(2, 16, 30)),
            (6, 4, "Combinado, Prof. Marcelo! Pedro e Sofia já estão com o kimono separado!", '{"OSS": [2]}', _iso_days_ago(2, 17, 5)),
        ]
        conn.executemany(
            "INSERT INTO messages (channel_id, user_id, body, reactions_json, created_at) VALUES (?,?,?,?,?)",
            messages_data,
        )

        # Kids pedagogical notes
        kids_notes_data = [
            (13, 2, 5, 5, 5, "Pedro demonstrou liderança incrível ajudando os colegas novos nos rolamentos e executou a saída dos 100kg com muita calma.", _iso_days_ago(3, 18, 50)),
            (13, 2, 5, 4, 5, "Ótima evolução no equilíbrio em pé. Faltam apenas 3 aulas para atingir a meta de avaliação para o 3º grau!", _iso_days_ago(12, 18, 45)),
            (14, 2, 5, 4, 5, "Sofia super concentrada na aula de hoje! Aprendeu a fuga de quadril e sorriu o treino inteiro.", _iso_days_ago(3, 18, 55)),
            (15, 2, 4, 5, 4, "Enzo muito focado nos drills de queda para o festival. Excelente postura!", _iso_days_ago(4, 18, 40)),
        ]
        conn.executemany(
            """
            INSERT INTO kids_notes (student_id, coach_id, discipline_score, technique_score, teamwork_score, comment, created_at)
            VALUES (?,?,?,?,?,?,?)
            """,
            kids_notes_data,
        )

        # Recent payments
        ref_month = today.strftime("%Y-%m")
        payments_data = [
            (3, 390.0, "Cartão Recorrente", ref_month, "pago", (today - timedelta(days=12)).isoformat()),
            (4, 540.0, "Pix", ref_month, "pago", (today - timedelta(days=8)).isoformat()),
            (5, 350.0, "Cartão Recorrente", ref_month, "pago", (today - timedelta(days=10)).isoformat()),
            (6, 390.0, "Pix", ref_month, "pago", (today - timedelta(days=14)).isoformat()),
            (12, 320.0, "Cartão Recorrente", ref_month, "pago", (today - timedelta(days=11)).isoformat()),
            (13, 290.0, "Pix", ref_month, "pago", (today - timedelta(days=8)).isoformat()),
        ]
        conn.executemany(
            "INSERT INTO payments (user_id, amount, method, reference_month, status, paid_at) VALUES (?,?,?,?,?,?)",
            payments_data,
        )

        # One retention contact log on Diego
        conn.execute(
            "INSERT INTO retention_contacts (student_id, contacted_by, note, created_at) VALUES (?,?,?,?)",
            (9, 1, "Enviado convite para voltar na turma de Gi Fundamentos das 19h.", _iso_days_ago(2, 11, 0)),
        )
