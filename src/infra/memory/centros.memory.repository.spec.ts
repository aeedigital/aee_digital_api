import { ConflictException } from '@nestjs/common';
import { CentrosMemoryRepository } from './centros.memory.repository';

describe('CentrosMemoryRepository location', () => {
  const input = {
    funcionamento: {} as any,
    nomeCentro: 'Centro',
    nomeCurto: 'C',
    cnpjCentro: '123',
    dataFundacao: '2020-01-01',
    regional: 'r1',
    endereco: 'Rua 1',
    cep: '000',
    bairro: 'B',
    cidade: 'C',
    estado: 'E',
    pais: 'BR',
  };

  it('initializes the status on create and preserves it through partial updates', async () => {
    const repository = new CentrosMemoryRepository();
    const pending = await repository.create(input);
    const classified = await repository.create({ ...input, status: 'ATIVO' });

    expect(pending.status).toBe('PENDENTE');
    await expect(repository.findById(pending.id)).resolves.toMatchObject({
      status: 'PENDENTE',
    });
    await expect(repository.update(classified.id, { nomeCentro: 'Novo' }))
      .resolves.toMatchObject({ status: 'ATIVO' });
  });

  it('excludes closed and departed centers unless historical visibility is requested', async () => {
    const repository = new CentrosMemoryRepository();
    const pending = await repository.create(input);
    const closed = await repository.create({ ...input, status: ' Encerrada ' });
    const departed = await repository.create({ ...input, status: 'DESFILIADA' });

    await expect(repository.findAll({ includeInactive: false })).resolves.toEqual([pending]);
    await expect(repository.findAll({ includeInactive: true })).resolves.toEqual([
      pending, closed, departed,
    ]);
  });

  it('saves location only for the expected address', async () => {
    const repository = new CentrosMemoryRepository();
    const centro = await repository.create(input);
    const updated = await repository.saveLocation(
      centro.id,
      input,
      {
        status: 'CONFIRMADA',
        latitude: -23,
        longitude: -46,
        addressHash: 'hash',
      },
    );
    expect(updated.location).toEqual(
      expect.objectContaining({ latitude: -23, longitude: -46 }),
    );
  });

  it('rejects a result for a different address', async () => {
    const repository = new CentrosMemoryRepository();
    const centro = await repository.create(input);
    await expect(
      repository.saveLocation(
        centro.id,
        { ...input, endereco: 'Rua antiga' },
        { status: 'ERRO', addressHash: 'hash' },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
