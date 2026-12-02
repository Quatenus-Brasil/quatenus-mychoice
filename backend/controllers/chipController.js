import Chip from "../models/chipModel.js";
import { findChipDependents } from "../services/dependencyCheck.js";

const createChip = async (request, response) => {
  try {
    const newChip = {
      name: request.body.name,
      code: request.body.code,
      desc: request.body.desc,
      price: request.body.price,
      createdBy: request.user._id,
      updatedBy: request.user._id,
    };

    const chip = await Chip.create(newChip);

    return response.status(201).json({ success: true, message: "Chip criado com sucesso", result: chip });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.code) {
      return response.status(409).json({
        success: false,
        message: "Já existe um chip com este código",
      });
    }

    console.log(error);
    return response.status(500).json({ success: false, message: error.message });
  }
};

const findAllChips = async (request, response) => {
  try {
    const allChips = await Chip.find({}).select("name code desc").lean();

    return response.status(200).json({ success: true, message: "Todos os chips foram encontrados com sucesso", result: allChips });
  } catch (error) {
    console.log(error);
    return response.status(500).json({ success: false, message: error.message });
  }
};

const findChipById = async (request, response) => {
  try {
    const { id } = request.params;

    const chip = await Chip.findById(id).populate("createdBy", "name email").populate("updatedBy", "name email");

    if (!chip) {
      return response.status(404).json({ success: false, message: "Nenhum chip encontrado" });
    }

    const canSeePrice =
      request.user.admin === true ||
      (request.user.manager === true &&
        (request.user.sector === "Suporte & Operações" ||
          request.user.sector === "Direção" ||
          request.user.sector === "Compras" ||
          request.user.sector === "Logística"));

    if (!canSeePrice) {
      chip.price = undefined;
    }

    return response.status(200).json({ success: true, message: "Chip encontrado com sucesso", result: chip });
  } catch (error) {
    console.log(error);
    return response.status(500).json({ success: false, message: error.message });
  }
};

const deleteChip = async (request, response) => {
  try {
    const { id } = request.params;
    const chip = await Chip.findById(id);

    if (!chip) {
      return response.status(404).json({ success: false, message: "Chip não encontrado" });
    }

    const dependents = await findChipDependents(id);

    if (dependents.length > 0) {
      return response.status(409).json({
        success: false,
        message: `O chip "${chip.name}" não pode ser excluído pois está em uso em ${dependents.length} registro(s).`,
        result: dependents,
      });
    }

    await chip.deleteOne();

    return response.status(200).json({ success: true, message: `O chip "${chip.name}" foi excluído com sucesso` });
  } catch (error) {
    console.log(error);
    return response.status(500).json({ success: false, message: error.message });
  }
};

const editChip = async (request, response) => {
  try {
    const { id } = request.params;

    const updateData = {
      ...request.body,
      updatedBy: request.user._id,
    };

    const updatedChip = await Chip.findByIdAndUpdate(id, updateData, { returnDocument: "after", runValidators: true });

    if (!updatedChip) {
      return response.status(404).json({ success: false, message: "Chip não encontrado" });
    }

    return response.status(200).json({ success: true, message: "Chip editado", result: updatedChip });
  } catch (error) {
    if (error?.code === 11000 && error.keyPattern?.code) {
      return response.status(409).json({
        success: false,
        message: "Já existe um chip com este código",
      });
    }

    console.log(error);
    return response.status(500).json({ success: false, message: error.message });
  }
};

export { createChip, findAllChips, findChipById, deleteChip, editChip };
