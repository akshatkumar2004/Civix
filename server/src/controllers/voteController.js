import { asyncHandler } from '../utils/asyncHandler.js';
import { castVote, getMyVotes } from '../services/voteService.js';

function makeVoteHandler(type) {
  return asyncHandler(async (req, res) => {
    const result = await castVote({
      complaintId: req.params.id,
      user: req.user,
      type,
    });

    res.status(201).json({
      success: true,
      data: {
        complaint: result.complaint,
        vote: result.vote,
        transitionedToAdminReview: result.transitionedToAdminReview,
      },
      message: `${type === 'confirm' ? 'Confirmed' : 'Supported'} issue`,
    });
  });
}

export const confirmVoteHandler = makeVoteHandler('confirm');
export const supportVoteHandler = makeVoteHandler('support');

export const getMyVotesHandler = asyncHandler(async (req, res) => {
  const votes = await getMyVotes(req.params.id, req.user._id);

  res.status(200).json({
    success: true,
    data: { votes },
  });
});

export const listCommunityFeedHandler = asyncHandler(async (req, res) => {
  const { listCommunityFeed } = await import('../services/complaintService.js');
  const result = await listCommunityFeed(req.query);

  res.status(200).json({
    success: true,
    data: { complaints: result.items },
    meta: result.meta,
  });
});
