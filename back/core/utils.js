export const asyncHandler = (fn) => {
  return (req, res, next) => {
    Promise.resolve()
      .then(() => fn(req, res, next))
      .catch(next);
  };
};

export const catchAsync = asyncHandler;

export default {
  asyncHandler,
  catchAsync,
};
