"""Gera um JSON de conciliação de status a partir do Excel, com leitura da API.

Dependências: python3 -m pip install openpyxl
Uso: python3 scripts/conciliar-centros-status.py \
    planilha.xlsx --output conciliacao.json
"""

import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import unicodedata
from urllib.error import URLError
from urllib.request import Request, urlopen

from openpyxl import load_workbook


def normalize(value):
    if value is None:
        return ""
    text = unicodedata.normalize("NFKD", str(value).casefold())
    text = "".join(char for char in text if not unicodedata.combining(char))
    return " ".join(re.findall(r"[^\W_]+", text))


def read_rows(path):
    workbook = load_workbook(path, read_only=True, data_only=True)
    try:
        rows = workbook["Página1"].iter_rows(min_row=2, max_col=6, values_only=True)
        expected = (
            "regional", "nome da casa espirita",
            "nome curto ou apelido da casa se houver", "cidade", "uf",
        )
        header = tuple(map(normalize, next(rows, ())))
        if header[:5] != expected or header[5:6] != ("situacao integrado inscrito",):
            raise ValueError("Cabeçalho inesperado na aba Página1.")
        fields = ("regional", "nome", "apelido", "cidade", "uf", "statusProposto")
        return [
            {"linha": line, **dict(zip(fields, values))}
            for line, values in enumerate(rows, start=3)
            if any(value is not None for value in values)
        ]
    finally:
        workbook.close()


def reconcile(rows, centros, regionals):
    regional_names = {
        str(regional["_id"]): regional.get("NOME_REGIONAL")
        for regional in regionals
    }
    index = defaultdict(dict)
    for centro in centros:
        regional = str(centro.get("REGIONAL", ""))
        location = (
            normalize(regional_names.get(regional, regional)),
            normalize(centro.get("CIDADE")),
            normalize(centro.get("ESTADO")),
        )
        if not all(location):
            continue
        for name in {normalize(centro.get("NOME_CENTRO")), normalize(centro.get("NOME_CURTO"))} - {""}:
            index[(*location, name)][str(centro["_id"])] = centro

    results = []
    for row in rows:
        result = {**row, "centroId": None, "candidatos": []}
        results.append(result)
        location = tuple(normalize(row[field]) for field in ("regional", "cidade", "uf"))
        names = {normalize(row["nome"]), normalize(row["apelido"])} - {""}
        valid_status = normalize(row["statusProposto"]) in {
            "integrado", "inscrito", "encerrada", "desfiliada",
        }
        if not all(location) or not names or not valid_status:
            result["resultado"] = "dados_insuficientes" if valid_status else "status_invalido"
            continue
        candidates = {}
        for name in names:
            candidates.update(index.get((*location, name), {}))
        result["candidatos"] = sorted(candidates)
        if len(candidates) == 1:
            centro_id, centro = next(iter(candidates.items()))
            result.update(resultado="encontrado", centroId=centro_id)
            if "STATUS" in centro:
                result["statusAtual"] = centro["STATUS"]
        else:
            result["resultado"] = "ambiguo" if candidates else "nao_encontrado"

    claims = Counter(result["centroId"] for result in results if result["centroId"])
    for result in results:
        if result["centroId"] and claims[result["centroId"]] > 1:
            result.update(resultado="id_repetido", centroId=None)
            result.pop("statusAtual", None)
    return results


def fetch_records(api_url, resource):
    request = Request(f"{api_url.rstrip('/')}/{resource}", headers={"Accept": "application/json"})
    with urlopen(request, timeout=30) as response:
        records = json.load(response)
    if not isinstance(records, list) or not all(
        isinstance(record, dict) and record.get("_id") for record in records
    ):
        raise ValueError(f"Resposta inesperada de GET /{resource}.")
    return records


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("planilha", type=Path)
    parser.add_argument(
        "--api-url",
        default="https://vf7xhmyixb.execute-api.us-east-1.amazonaws.com/prod",
        help="URL base da AEE Digital API",
    )
    parser.add_argument("--output", required=True, type=Path, help="Caminho de um novo arquivo JSON")
    args = parser.parse_args()
    try:
        rows = read_rows(args.planilha)
        centros = fetch_records(args.api_url, "centros")
        regionals = fetch_records(args.api_url, "regionais")
        results = reconcile(rows, centros, regionals)
        summary = dict(Counter(result["resultado"] for result in results))
        data = {"planilha": args.planilha.name, "aba": "Página1", "total": len(results),
                "resumo": summary, "centros": results}
        with args.output.open("x", encoding="utf-8") as output:
            output.write(json.dumps(data, ensure_ascii=False, indent=2) + "\n")
    except (URLError, TimeoutError) as error:
        parser.exit(1, f"Falha ao consultar a API: {error}\n")
    except (OSError, KeyError, ValueError) as error:
        parser.exit(1, f"Falha na conciliação: {error}\n")
    print(f"{args.output}: {len(results)} linhas. {summary}")


if __name__ == "__main__":
    main()
