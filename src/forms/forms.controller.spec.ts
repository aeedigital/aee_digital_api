import { Test, TestingModule } from '@nestjs/testing';
import { FormsController } from './forms.controller';
import { FormsAppService } from '../application/forms/forms.service';

describe('FormsController', () => {
  let controller: FormsController;
  const service = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    updateOrCreate: jest.fn(),
    delete: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [FormsController],
      providers: [{ provide: FormsAppService, useValue: service }],
    }).compile();

    controller = module.get<FormsController>(FormsController);
    jest.clearAllMocks();
  });

  it('maps create payload', async () => {
    service.create.mockResolvedValue({ id: 'f1' });
    await controller.create({
      NAME: 'Form 1',
      VERSION: 1,
      CREATEDBY: 'user',
      PAGES: [
        {
          NAME: 'Page',
          ROLE: 'role',
          QUIZES: [
            {
              CATEGORY: 'cat',
              QUESTIONS: [{ GROUP: ['q1'], IS_MULTIPLE: false }],
            },
          ],
        },
      ],
    } as any);

    expect(service.create).toHaveBeenCalledWith({
      name: 'Form 1',
      version: 1,
      createdBy: 'user',
      pages: [
        {
          name: 'Page',
          role: 'role',
          quizes: [
            {
              category: 'cat',
              questions: [{ group: ['q1'], isMultiple: false }],
            },
          ],
        },
      ],
    });
  });

  it('maps filters for list', async () => {
    service.findAll.mockResolvedValue([]);
    await controller.findAll({ NAME: 'Form 1', fields: 'NAME' } as any);
    expect(service.findAll).toHaveBeenCalledWith({
      name: 'Form 1',
      fields: 'NAME',
    });
  });

  it('returns populated question groups in the public uppercase format', async () => {
    service.findOne.mockResolvedValue({
      id: 'f1',
      name: 'Form 1',
      version: 1,
      createdBy: 'user',
      pages: [
        {
          name: 'Page',
          quizes: [
            {
              category: 'Cadastro',
              questions: [
                {
                  isMultiple: false,
                  group: [
                    {
                      id: 'q1',
                      question: 'Nome',
                      answerType: 'String',
                      isRequired: true,
                      isMultiple: false,
                      presetValues: [],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    });

    const response = await controller.findOne('f1');

    expect(
      response.PAGES[0].QUIZES[0].QUESTIONS[0].GROUP[0],
    ).toEqual({
      _id: 'q1',
      QUESTION: 'Nome',
      ANSWER_TYPE: 'String',
      IS_REQUIRED: true,
      IS_MULTIPLE: false,
      PRESET_VALUES: [],
      ROLE: undefined,
    });
  });

  it('maps a partial update without clearing pages', async () => {
    service.update.mockResolvedValue({ id: 'f1', version: 2 });

    await controller.update('f1', { VERSION: 2 });

    expect(service.update).toHaveBeenCalledWith('f1', {
      version: 2,
    });
  });
});
